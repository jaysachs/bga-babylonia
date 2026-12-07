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

namespace Bga\Games\babylonia\Model;

class TurnProgress
{
    /** @param list<Move> $moves */
    function __construct(public array &$moves = []) {}

    public function addMove(Move $move): void
    {
        $this->moves[] = $move;
    }

    public function previousMove(): ?Move {
        $x = count($this->moves);
        if ($x == 0) {
            return null;
        }
        return $this->moves[$x - 1];
    }

    public function undoLastMove(): Move
    {
        $move = array_pop($this->moves);
        if ($move == null) {
            throw new \LogicException("No moves to undo!");
        }
        return $move;
    }

    /** @return PieceType[] */
    public function uniqueNoblesPlayed(): array
    {
        $seen = [];
        foreach ($this->moves as &$move) {
            if ($move->piece->isNoble()) {
                $seen[$move->piece->value] = 1;
            }
        }
        return array_map(fn ($p) => PieceType::from($p), array_keys($seen));
    }

    public function allMovesOnLand(Board $board): bool {
        foreach ($this->moves as &$move) {
            $hex = $board->hexAt($move->rc);
            if ($hex->isWater()) {
                return false;
            }
        }
        return true;
    }

    public function numberNoblesPlayed(): int {
        $n = 0;
        foreach ($this->moves as &$move) {
            if ($move->piece != PieceType::FARMER) {
                $n++;
            }
        }
        return $n;
    }
}
