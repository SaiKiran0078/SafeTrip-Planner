up:
	docker compose up --build -d
down:
	docker compose down
test:
	cd backend && npm run check
build:
	cd frontend && npm run build
