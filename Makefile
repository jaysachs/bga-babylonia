#
GAME=babylonia
SFTP=sftp://vagabond:@sftp.studio.boardgamearena.com

STATS=modules/php/Stats.php
GENSTATS=../bgautil/genstats/genstats.php
JS=modules/js/Game.js
PHPSTAN_LEVEL=10
WORK=work
STUBS=$(WORK)/module/table/table.game.php

.PHONY: build test phpstan deploy clean pull-boilerplate sprites quick-deploy

$(JS): src/**/*.ts src/*.ts tsconfig.json *.d.ts
	NO_COLOR=true npm run build:ts

$(STATS): $(GENSTATS) stats.jsonc Makefile
	php $(GENSTATS) $(GAME)  > $(STATS)

build: $(JS) $(STATS) $(STUBS) sprites

test: build
	phpunit --bootstrap tests/autoload.php tests/php --testdox

$(WORK):
	mkdir $(WORK)

$(STUBS): $(WORK) _ide_helper.php Makefile
	mkdir -p $(WORK)/module/table
	perl -p -e 's/type_arg=null,/type_arg,/;' -e 's/  exit/\/\/ exit/;' -e 's/APP_GAMEMODULE_PATH = ""/APP_GAMEMODULE_PATH = "work\/"/;' -e 's/{}\(\)\;/{}\;/;' -e 's/function clienttranslate/function clienttranslate(string \x{24}text): string { return \x{24}text; }\n    function xclienttranslate/;' _ide_helper.php > $(STUBS)

phpstan: build
	phpstan --autoload-file=_ide_helper.php --level=$(PHPSTAN_LEVEL) --memory-limit=1G analyse modules/php modules/php/Utils modules/php/Model modules/php/States tests/php

deploy: test
	lftp -e 'cd $(GAME); mirror -e -R --exclude .vscode/ --exclude .git/ --exclude local/ --exclude misc/ --exclude bga-framework.d.ts --exclude package.lock --exclude .phpunit* --exclude node_modules*/ --exclude _ide_helper.php; exit' $(SFTP)

quick-deploy: test
	lftp -e 'cd $(GAME); put -O modules/js modules/js/Game.js; put babylonia.css; exit' $(SFTP)

pull-boilerplate:
	lftp -e 'cd $(GAME); set xfer:clobber true; get _ide_helper.php; get bga-framework.d.ts; exit' $(SFTP)

clean:
	rm -rf $(JS) $(STATS) img/pieces.png img/zcards.png

sprites: img/pieces.png img/zcards.png

IMGSRCDIR=misc/img
PIECEIMGSRCS=$(IMGSRCDIR)/P-*-*.png $(IMGSRCDIR)/Ziggurat-*.png $(IMGSRCDIR)/City-*.png $(IMGSRCDIR)/Crop-*.png
img/pieces.png: $(PIECEIMGSRCS)
	magick montage -background transparent -tile 6x7 -geometry 200x173+0+0 $(PIECEIMGSRCS) img/pieces.png

ZCARDIMGSRCS=$(IMGSRCDIR)/zcard-*.png
img/zcards.png: $(ZCARDIMGSRCS)
	magick montage -background transparent -tile 9x1 -geometry 330x530+0+0 $(ZCARDIMGSRCS) img/zcards.png
