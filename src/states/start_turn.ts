import { BabyloniaState } from "./base";

export class StartTurnState extends BabyloniaState {
    override onEnteringState(args: {prev_moves: Record<number, Record<number,number[]>>}, isCurrentPlayerActive: boolean): void {
        this.boardManager.updateOthersMoves(args.prev_moves[this.bga.players.getCurrentPlayerId()]);
    }
}