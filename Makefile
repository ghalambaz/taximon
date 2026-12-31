PREFIX ?= $(HOME)/.local
.PHONY: build laws run stop restart test install

build: ## build ./taximon
	CGO_ENABLED=0 go build -trimpath -o taximon .

laws: build ## download or update the tax laws
	./taximon -update-laws

run: build ## start, replacing a copy that is already running
	./taximon -open -restart

restart: run

stop: build ## stop the running app
	./taximon -stop

test:
	node test/tax.test.js && node test/hints.test.js && node test/loss.test.js && go vet ./... && go test ./...

install: build ## copy to ~/.local/bin and add it to the app menu
	mkdir -p $(PREFIX)/bin $(PREFIX)/share/applications $(PREFIX)/share/icons/hicolor/scalable/apps
	cp taximon $(PREFIX)/bin/taximon
	cp web/icon.svg $(PREFIX)/share/icons/hicolor/scalable/apps/taximon.svg
	printf '[Desktop Entry]\nType=Application\nName=Taximon\nExec=%s/bin/taximon -open\nIcon=taximon\nCategories=Office;Finance;\n' "$(PREFIX)" > $(PREFIX)/share/applications/taximon.desktop
