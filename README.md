# Skola24 Schedule

A small personal project that scrapes a Skola24 timetable and serves it through a simple API for an iOS Scriptable lock screen widget.

> Work in progress. The login/scraping flow is tailored to my setup and may need changes for other schools or municipalities.

## How it works

- `app/scripts/login.py` logs into Skola24 with Playwright and saves `auth.json`.
- `app/scripts/timetable.py` reads the timetable and writes `timetable.json`.
- `app/server/server.py` serves the timetable as JSON and refreshes it every hour.
- `scriptable/lockscreen-widget.js` fetches the next lesson and displays it in a Scriptable widget.

## Requirements

- Docker and Docker Compose
- Python 3 (for generating an API key)
- An iOS device with [Scriptable](https://scriptable.app/) for the widget

## Setup

1. Clone the repository:

   ```sh
   git clone https://github.com/Gurrasso/skola24-schedule.git
   cd skola24-schedule
   ```

2. Generate an API key:

   ```sh
   python app/scripts/generate_api_key.py
   ```

   Save the printed key securely. It cannot be recovered later. The script also writes the key hash to `secrets/api_key_hash`, which is mounted into the container.

3. Set up the Scriptable widget:

   - Copy `scriptable/lockscreen-widget.js` into a new Scriptable script.
   - Set `TIMETABLE_URL` to your server's timetable endpoint (for example `http://<your-server-ip>/timetable`).
   - Store your API key in the Scriptable Keychain under `timetable_api_key`:

     ```js
     Keychain.set("timetable_api_key", "YOUR_API_KEY")
     ```

## Run

Start the app:

```sh
docker compose up --build
```

On startup, the container runs the Skola24 login flow interactively. Follow the prompts to enter your Skola24 domain/municipality and credentials.

If you do not see the prompts, attach to the app container from another terminal:

```sh
docker compose attach app
```

To detach without stopping the container, press `Ctrl-p` then `Ctrl-q`.

## API

- `GET /timetable` - returns the timetable JSON. Requires `Authorization: Bearer <API_KEY>`.
- `GET /status` - basic health check.

## Notes

- Credentials are not stored by this project, except for the Playwright auth state (`auth.json`) created during login.
- The timetable is refreshed by the server every hour.
- The included Caddy config proxies the app on port 80.
