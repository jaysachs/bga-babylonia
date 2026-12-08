<?php

/**
 *------
 * BGA framework: Gregory Isabelli & Emmanuel Colin & BoardGameArena
 * babylonia implementation : © Jay Sachs <vagabond@covariant.org>
 *
 * Copyright 2024 Jay Sachs <vagabond@covariant.org>
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * This code has been produced on the BGA studio platform for use on http://boardgamearena.com.
 * See http://en.boardgamearena.com/#!doc/Studio for more information.
 */

declare(strict_types=1);

namespace Bga\Games\babylonia;

use Bga\Games\babylonia\Model\Model;
use Bga\Games\babylonia\Model\PersistentStore;
use Bga\GameFramework\Table;
use Bga\Games\babylonia\Model\PieceType;
use Bga\Games\babylonia\Model\Terrain;
use Bga\Games\babylonia\Model\ZigguratCardType;
use Bga\Games\babylonia\States\StartTurn;
use Bga\Games\babylonia\Utils\Arrays;
use Bga\Games\babylonia\Utils\DefaultDb;
use Bga\Games\babylonia\Utils\Log;
use Bga\Games\babylonia\Utils\Logger;

class GameLogger implements Logger {
	function __construct(private Table $table) { }

	public function debug(string $msg): void {
		$this->table->debug($msg);
	}

	public function dump(string $prefix, mixed $obj): void {
		$this->table->dump($prefix, $obj);
	}

	public function error(string $msg): void {
		$this->table->error($msg);
	}

	public function trace(string $msg): void {
		$this->table->trace($msg);
	}

	public function warn(string $msg): void {
		$this->table->warn($msg);
	}
}

class Game extends Table
{

	private Stats $stats;
    private PersistentStore $ps;

    public function __construct()
	{
		parent::__construct();

		Log::setImpl(new GameLogger($this));
		$logDecorator = new LogDecorator(\Closure::fromCallable($this->getPlayerNameById(...)));
		$this->notify->addDecorator($logDecorator->playerNames(...));
        $this->bga->notify->alwaysMergePrivate();
 		$this->stats = Stats::createForGame($this);
        $this->ps = new PersistentStore(new DefaultDb(), $this->globals, $this->playerScore, $this->playerScoreAux);

		$this->initGameStateLabels([]);
	}

    public function getGameProgression(): int {
        $model = new Model($this->ps, $this->stats, 0);
        $sid = $this->gamestate->getCurrentMainStateId();
        return $model->getProgressionPercent($sid, intval($this->getActivePlayerId()), $this->getNextPlayerTable());
    }

    /**
     * Migrate database.
     *
     * You don't have to care about this until your game has been
     * published on BGA. Once your game is on BGA, this method is
     * called everytime the system detects a game running with your
     * old database scheme. In this case, if you change your database
     * scheme, you just have to apply the needed changes in order to
     * update the game database and allow the game to continue to run
     * with your new version.
     *
     * @param int $from_version
     * @return void
     */
    public function upgradeTableDb($from_version)
    {
        //       if ($from_version <= 1404301345)
        //       {
        //            // ! important ! Use DBPREFIX_<table_name> for all tables
        //
        //            $sql = "ALTER TABLE DBPREFIX_xxxxxxx ....";
        //            $this->applyDbUpgradeToAllDB( $sql );
        //       }
        //
        //       if ($from_version <= 1405061421)
        //       {
        //            // ! important ! Use DBPREFIX_<table_name> for all tables
        //
        //            $sql = "CREATE TABLE DBPREFIX_xxxxxxx ....";
        //            $this->applyDbUpgradeToAllDB( $sql );
        //       }
    }

    /*
     * Gather all information about current game situation (visible by
     * the current player).
     *
     * The method is called each time the game interface is displayed
     * to a player, i.e.:
     *
     * - when the game starts
     * - when a player refreshes the game page (F5)
     */
    /**
     * @return array<string,mixed>
     */
    protected function getAllDatas(): array
    {
        // WARNING: We must only return information visible by the
        // current player.

        $model = new Model($this->ps, $this->stats, intval($this->getCurrentPlayerId()));

        /** @var list<array{row:int,col:int,hextype:string,piece:string,board_player:int}> */
        $board_data = [];
        foreach ($model->board()->allHexes(true) as $hex) {
            $board_data[] = [
                "rc" => $hex->rc,
                "terrain" => $hex->terrain->value,
                "piece" => $hex->terrain == Terrain::UNUSED ? null : $hex->piece->value,
                "board_player" => $hex->player_id,
                "scored" => $hex->scored,
            ];
        }
		$translated = [];
		foreach (PieceType::cases() as $tiletype) {
			$translated[$tiletype->value] = $tiletype->translated();
		}

        /** @var string[] */
        $orig_colors = $this->globals->get(self::GLOBALS_PLAYER_COLORS, []);
        $colors = array_values($orig_colors);

        /** @var array<int,array{captured_city_count:int,hand_size:int,pool_size:int,player_id:int,score:string,color_index:int}> */
        $players = [];
        $total_captured_city_count = 0;
        foreach ($model->allPlayerInfo() as $pid => $pi) {
            $total_captured_city_count += $pi->captured_city_count;
            $color = $this->getPlayerColorById($pid);
            $players[$pid]["captured_city_count"] = $pi->captured_city_count;
            $players[$pid]["hand_size"] = $pi->hand->size();
            $players[$pid]["pool_size"] = $pi->pool->size();
            $players[$pid]["score"] = $pi->score;
            $players[$pid]["player_id"] = $pid;
            $players[$pid]["color_index"] = array_search($color, $colors) + 1;
        }

        $pis = $model->allPlayerInfo();
        $cpid = intval($this->getCurrentPlayerId());
        return [
            "players" => $players,
            'pool' => isset($pis[$cpid]) ? $model->getPoolContents() : null,
            'hand' => isset($pis[$cpid]) ? $pis[$cpid]->hand->serialize() : null,
            'board' => $board_data,
            'translated_pieces' => $translated,
            'potential_city_scoring' => $model->potentialCityScoring(),
            'captured_city_count' => $total_captured_city_count,
            'prev_moves' => $model->previousMoveRowCols($this->getNextPlayerTable()),
            'ziggurat_cards' =>
                array_map(
                    function ($z) {
                        return [
                            "type" => $z->type->value,
                            "owning_player_id" => $z->owning_player_id,
                            "used" => $z->used,
                            "tooltip" => $z->type->translated(),
                        ];
                    },
                    $model->components()->allZigguratCards()
                ),
        ];
    }

    private const GLOBALS_PLAYER_COLORS = "player_colors";

    /**
     * This method is called only once, when a new game is
     *  launched. In this method, you must setup the game according to
     *  the game rules, so that the game is ready to be played.
     * @param array<string,int> $options
     */
    protected function setupNewGame($players, $options = []): mixed
    {
        // Set the colors of the players with HTML color code.The
        // number of colors defined here must correspond to the
        // maximum number of players allowed for the gams.
        $gameinfos = $this->getGameinfos();
        $colors = array_values($gameinfos[self::GLOBALS_PLAYER_COLORS]);
        $this->globals->set("player_colors", $colors);
        Arrays::shuffle($colors);
        $query_values = [];
        foreach ($players as $player_id => $player) {
            // Now you can access both $player_id and $player array
            $query_values[] = vsprintf("('%s', '%s', '%s')", [
                $player_id,
                array_shift($colors),
                addslashes($player["player_name"]),
            ]);
        }

        // Create players based on generic information.
        static::DbQuery(
            sprintf(
                "INSERT INTO player (player_id, player_color, player_name) VALUES %s",
                implode(",", $query_values)
            )
        );

        // TODO: turn this into a game option?
        // $this->reattributeColorsBasedOnPreferences($players, $gameinfos['player_colors']);
        // $this->reloadPlayersBasicInfos();

        // Init game statistics.
        $this->stats->initAll();

        $this->ps->initializeGlobals();
        // Create the game.
        Model::createNewGame(
            $this->ps,
            array_keys($players),
            $this->optionEnabled(TableOption::ADVANCED_ZIGGURAT_CARDS)
        );

        // Activate first player once everything has been initialized and ready.
        $this->activeNextPlayer();

        return StartTurn::class;
    }

    function optionEnabled(TableOption $option): bool
    {
        return $this->tableOptions->get($option->value) > 0;
    }

    public function debug_empty_pool(int $player_id): void {
        $this->ps->debugEmptyPool($player_id);
    }

    public function debug_hand_to_farmers(int $player_id): void {
        $this->ps->handToFarmers($player_id);
    }

    public function debug_take_ziggurat_card(string $zctype, int $points = 0, bool $used = false): void {
        $active_player_id = intval($this->getActivePlayerId());
        $model = new Model($this->ps, $this->stats, $active_player_id);
        $model->selectZigguratCard(ZigguratCardType::from($zctype));
        $this->notify->all(
            "zigguratCardSelection",
            clienttranslate('${player_name} chose ziggurat card ${zcard}'),
            [
                "player_id" => $active_player_id,
                "zcard" => $zctype,
                "cardused" => $used,
                "points" => $points,
            ]
        );
    }
}
