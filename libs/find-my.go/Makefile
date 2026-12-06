.PHONY: build test lint fmt vet clean coverage

build:
	go build -o findmy-cli ./cmd/findmy-cli
	@echo "Built: ./findmy-cli"

test:
	go test -race -count=1 ./...

lint:
	golangci-lint run ./...

fmt:
	gofmt -w -s .

vet:
	go vet ./...

clean:
	rm -f findmy-cli coverage.out coverage.html

coverage:
	go test -coverprofile=coverage.out ./...
	go tool cover -html=coverage.out -o coverage.html
