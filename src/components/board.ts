import { BaseComponent } from "../libs/basecomponent";
import { BblPlayer, BblGamedatas, Hex, PieceType } from "../model/data";
import { Css } from "./css";
import { Html } from "../libs/html";
import { PieceManager } from "./piece";
import { TooltipManager } from "../libs/tooltips";
import { TextFormatter } from "../libs/textformatter";
import { LogManager } from "../libs/logmanager";

export type HexSelectionData = { hex: number, hexDiv: HTMLElement, piece: PieceType | null, capturedPieceDiv: HTMLElement | undefined | null, terrain: string };

class HexFormatter {

    private static col(rc: number): number {
        return rc % 100;
    }

    private static row(rc: number): number {
        return Math.trunc(rc / 100);
    }

    public static format(rc: number): string {
        const col = HexFormatter.col(rc);
        if (col < 0 || col > 50) return "??";
        return String.fromCharCode(col + 65) + String(HexFormatter.row(rc) + 1);
    }
}

export class BoardManager extends BaseComponent<HexSelectionData> {

    public constructor(private bga: Bga<BblPlayer, BblGamedatas>,
        private readonly logManager: LogManager,
        private readonly textFormatter: TextFormatter,
        private readonly tooltipManager: TooltipManager,
        private readonly pieceManager: PieceManager) {
        super();
        this.boardDiv = Html.div({});
    }

    private boardDiv: HTMLElement;
    private static readonly SCORED = 'bbl_scored';
    private static readonly SELECTABLE = 'bbl_selectable';
    private static readonly HIGHLIGHTED = 'bbl_highlighted';
    private static readonly SELECTED_PIECE = 'bbl_selected_piece';
    private static readonly PREVIOUSLY_PLAYED = 'bbl_played';

    private highlightMoves: boolean = false;

    public setup(): HTMLElement {
        this.textFormatter.registerFormatter('hex', (args) => this.renderHexArg(args.hex));
        this.logManager.registerProcessor('[bbl_hex]', (e) => this.addHexHover(e));

        const hmPref = this.bga.userPreferences.get(131);
        this.highlightMoves = hmPref == 1 || (hmPref == 2 && this.bga.tableOptions.isTurnBased());

        this.boardDiv = Html.div({id: 'bbl_board'});
        for (const hex of this.bga.gameui.gamedatas.board) {
            const hexDiv = this.makeHexDiv(hex);
            this.boardDiv.appendChild(hexDiv);
            if (hex.piece) {
                const piece = hex.piece;
                if (this.pieceManager.isNonEmpty(piece)) {
                    let pieceDiv = this.pieceManager.createDiv(piece, this.bga.players.getPlayerById(hex.board_player));
                    if (hex.scored) {
                        pieceDiv.classList.add(BoardManager.SCORED);
                    }
                    hexDiv.appendChild(pieceDiv);
                    if (this.pieceManager.isCity(piece)) {
                        pieceDiv.id = `bbl_city_${hex.rc}`;
                        this.tooltipManager.add(pieceDiv, () => this.cityScoringHover(hex.rc));
                    } else if (this.pieceManager.isField(hex.piece)) {
                        pieceDiv.id = `bbl_field_${hex.rc}`;
                        this.tooltipManager.add(pieceDiv, () => this.fieldScoringHover(hex.rc, piece));
                    }
                }
            } else {
                hexDiv.classList.add('bbl_outofplay');
                // mark "out of play"
            }
        }
        this.boardDiv.addEventListener('click', async e => this.onBoardClicked(e));
        this.updateOthersMoves(this.bga.gameui.gamedatas.prev_moves);

        return this.boardDiv;
    }

    private addHexHover(ele: HTMLElement): void {
        ele.addEventListener('mouseover', (e) => {
            this.highlightHex(Number(ele.getAttribute('bbl_hex')));
        })
        ele.addEventListener('mouseleave', (e) => {
            this.unhighlightHex(Number(ele.getAttribute('bbl_hex')));
        })
    }

    private renderHexArg(hex: number): HTMLElement {
        return Html.span({ text: HexFormatter.format(hex), attrs: { bbl_hex: String(hex) } });
    }

    static readonly hstart = 56.0; // this the (negative) offset on left of board
    static readonly vstart = 63.0; // this is the offset on the top of the board
    static readonly hdelta = 190; // this.height / 2.0 * 2.0 * (2.0 / 1.732) + 2.0;
    static readonly vdelta = 216; // 1.0 * this.height + 2.0;

    // Returns the hex (row,col) clicked on, or null if not a playable hex
    private selectedHexIfPlayableOrSelectable(target: EventTarget): number | null {
        let hexDiv = target as Element;
        while (hexDiv.parentElement != null && hexDiv.parentElement.id != this.boardDiv.id) {
            hexDiv = hexDiv.parentElement;
        }
        if (hexDiv.parentElement == null) {
            return null;
        }
        // now check if it's allowed
        if (!hexDiv.classList.contains(Css.PLAYABLE) && !hexDiv.classList.contains(BoardManager.SELECTABLE)) {
            return null;
        }
        const id = hexDiv.id.split('_');
        return Number(id[2]);
    }

    private hexForRc(rc: number): Hex | undefined {
        for (let hex of this.bga.gameui.gamedatas.board) {
            if (hex.rc == rc) {
                return hex;
            }
        };
        return undefined;
    }

    private async onBoardClicked(event: Event): Promise<boolean> {
        event.preventDefault();
        event.stopPropagation();

        if (!this.bga.players.isCurrentPlayerActive()) {
            return false;
        }

        const hex = this.selectedHexIfPlayableOrSelectable(event.target!);
        if (hex == null) {
            return false;
        }

        const hexDiv = this.hexDiv(hex);
        const pieceDiv = hexDiv.firstElementChild as HTMLElement | null;
        const piece = this.pieceManager.pieceTypeFrom(pieceDiv);
        await super.dispatch({ hex, hexDiv, piece, capturedPieceDiv: pieceDiv, terrain: this.hexForRc(hex)!.terrain})
        return false;
    }


    private hexDivId(rc: number): string {
        return `bbl_hex_${rc}`;
    }

    private makeHexDiv(hex: Hex): HTMLElement {
        const row = Math.trunc(hex.rc / 100);
        const col = Math.trunc(hex.rc % 100);
        const top = 100 * (BoardManager.vstart + row * BoardManager.vdelta / 2) / 2709.0;
        const left = 100 * (BoardManager.hstart + col * BoardManager.hdelta) / 3385.0;
        return Html.div({ id: this.hexDivId(hex.rc), style: [`top:${top}%`, `left:${left}%`], attrs: { bbl_terrain: hex.terrain } });
    }

    private playersInPlayerNoOrder(): BblPlayer[] {
        return this.bga.gameui.gamedatas.playerorder.map(
            pid => this.bga.players.getPlayerById(pid)!
        );
    }

    private cityScoringHover(rc: number): HTMLElement {
        const scores = this.bga.gameui.gamedatas.potential_city_scoring[String(rc)]!;
        return Html.div({ classes: ['bbl_piece_hover', 'bbl_city_scoring_hover'] },
            Html.span({ text: _("Current points") }),
            Html.div({ classes: 'bbl_piece_hover_details' },
                ... this.playersInPlayerNoOrder().map(
                    p => this.pieceManager.createDiv("hidden", p, String(scores[String(p.player_id)] ?? 0)))
            )
        )
    }

    public highlightHex(rc: number): void {
        this.hexDiv(rc).classList.add(BoardManager.HIGHLIGHTED);
    }

    public unhighlightHex(rc: number): void {
        this.hexDiv(rc).classList.remove(BoardManager.HIGHLIGHTED);
    }

    private fieldScoringHover(rc: number, piece: PieceType): HTMLElement {
        return Html.div({ classes: ['bbl_field_scoring_hover','bbl_piece_hover'] },
            Html.span({ text: _("Field points") }),
            Html.div({ classes: 'bbl_piece_hover_details' },
                this.pieceManager.createDiv(piece),
                Html.div({ text: `${this.fieldPoints(piece)}` })
            )
        )
    }

    private fieldPoints(piece: PieceType): number {
        switch (piece) {
            case 'field_5': return 5;
            case 'field_6': return 6;
            case 'field_7': return 7;
            case 'field_x': return this.bga.gameui.gamedatas.captured_city_count;
            default:
                console.error("asking field points for non-field: ", piece);
                return 0;
        }
    }

    public updateOthersMoves(moves: Record<number,number[]>) {
        if (!this.highlightMoves) { return; }
        const currPid = this.bga.players.getCurrentPlayerId();

        // don't show for non-players
        if (!this.bga.gameui.gamedatas.players[currPid]) { return; }

        this.boardDiv.querySelectorAll(`.${BoardManager.PREVIOUSLY_PLAYED}`)
            .forEach(el => el.classList.remove(BoardManager.PREVIOUSLY_PLAYED));
        Object.entries(moves).forEach((mv) => {
            // if (Number(mv[0]) !== currPid) {
                mv[1].forEach(rc => {
                    this.boardDiv.querySelector('#' + this.hexDivId(rc))?.classList.add(BoardManager.PREVIOUSLY_PLAYED)
                })
            // }
        });
    }

    public hexDiv(rc: number): HTMLElement {
        return $(this.hexDivId(rc))!;
    }

    public markHexScored(rc: number): void {
        this.hexDiv(rc).firstElementChild?.classList.add(BoardManager.SCORED);
    }

    private markHexPlayable(rc: number): void {
        this.hexDiv(rc).classList.add(Css.PLAYABLE);
    }

    public unmarkHexPlayable(rc: number): void {
        this.hexDiv(rc).classList.remove(Css.PLAYABLE);
    }

    public markAllHexesUnplayable(): void {
        this.boardDiv.querySelectorAll('.' + Css.PLAYABLE)
            .forEach(div => div.classList.remove(Css.PLAYABLE));
    }

    public markHexesSelectable(hexes: number[]): void {
        hexes.forEach((hex) => this.hexDiv(hex).classList.add(BoardManager.SELECTABLE));
    }

    public unmarkHexesSelectable(hexes: number[]): void {
        hexes.forEach((hex) => this.hexDiv(hex).classList.remove(BoardManager.SELECTABLE));
    }

    public markHexesPlayable(pieceType: PieceType, hexes: number[]): void {
        this.boardDiv.setAttribute(BoardManager.SELECTED_PIECE, pieceType);
        hexes.forEach((hex) => this.markHexPlayable(hex));
    }

    public unmarkHexesPlayable(hexes: number[]): void {
        this.boardDiv.removeAttribute(BoardManager.SELECTED_PIECE);
        hexes.forEach((hex) => this.unmarkHexPlayable(hex));
    }

    public markHexSelected(rc: number): void {
        Array.from(this.boardDiv.children).forEach(div => div.classList.remove(Css.SELECTED));
        this.hexDiv(rc).classList.add(Css.SELECTED);
    }

    public unmarkHexSelected(rc: number): void {
        this.hexDiv(rc).classList.remove(Css.SELECTED);
    }
}