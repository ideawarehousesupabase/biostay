# BioStay OS

An MVP that decides whether a specific hotel room is ready for a specific guest, and shows why.

Staff accounts live in Firebase Firestore. Everything else (rooms, bookings, protocols, passports, feedback) is fictional sample data kept in the browser's localStorage.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5173. The guest pages at `/guest` work straight away. Staff pages need Firebase set up first.

## Set up Firebase

1. In the Firebase console, create a project and a **Firestore** database. Leave Firebase Authentication off; the app does not use it.
2. Go to Project settings > Service accounts > Generate new private key. From the downloaded JSON, copy into `.env`:
   - `project_id` to `FIREBASE_PROJECT_ID`
   - `client_email` to `FIREBASE_CLIENT_EMAIL`
   - `private_key` to `FIREBASE_PRIVATE_KEY`, in double quotes, keeping the `\n` characters
3. Set `SESSION_SECRET` to a random value of at least 32 characters:
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
4. Paste the contents of `firestore.rules` into Firestore > Rules and publish. This blocks all direct browser access.
5. Restart `npm run dev`.

The `VITE_FIREBASE_*` values are read in `src/config/firebase.ts`, but sign-in does not need them: the browser never talks to Firestore, only the server does.

Never commit `.env` or the downloaded JSON file.

## Demonstration walkthrough

Register three accounts, one for each role. Before each demo, choose **Reset demo data** in the menu: Room 204's scented clean is set to 90 minutes ago, and the two-hour rule stops applying 30 minutes later.

| Step | Who | Where |
| --- | --- | --- |
| Request a low-fragrance room and feather-free bedding | Guest | `/guest/BS-2401/preferences` |
| Choose Amelia Hartley, then Room 204, then **Allocate and request preparation** | Front desk | Room Suitability & Allocation |
| See the room blocked, with reasons | Supervisor | Room Release Gate |
| Complete the four tasks and submit | Housekeeping | BioTurnover Protocols |
| Confirm, approve and generate the passport | Supervisor | Room Release Gate |
| Open the passport | Guest | `/guest/BS-2401/passport` |
| Send feedback that reports an odour | Guest | `/guest/BS-2401/feedback` |
| See the outcome | Supervisor | Insights & Outcomes |
| Assess Room 204 for Noah Fitzgerald: it is now blocked for review | Front desk | Room Suitability & Allocation |

Use one browser for the whole demo. The data does not travel between browsers or devices, so a passport QR code only opens where it was created.

## Preparation rules

The values are in `PROTOCOL_RULES` in `src/domain/config.ts`. The two-hour fragrance window is from the business plan. The ventilation times (30 and 60 minutes) are **placeholders awaiting the founder's approval**.

## Where things are

- `src/domain/`: the six engines, as plain functions with no interface code
- `src/store/`: localStorage and the signed-in session
- `src/pages/`, `src/components/`: the interface
- `server/`: registration, login and sessions
- `tests/`: `npm test`

## Build and host

`npm run build`, then `npm start` serves the app and the account server together on `PORT` (8787 by default). Set `NODE_ENV=production` when hosting over HTTPS so the session cookie is marked secure.

## Limits of this demonstration

- Anyone can register with any role, including Supervisor.
- Roles are enforced in the browser for operational data, because that data is in localStorage.
- Guest pages are protected only by the booking reference.
