# Habit Forge Backend

## Setup

1. Install dependencies:
   ```sh
   cd backend
   npm install
   ```
2. Add your MongoDB URI and Firebase config to `.env`:
   ```env
   MONGODB_URI=your_mongodb_uri_here
   FIREBASE_PROJECT_ID=your_firebase_project_id_here
   FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account",...}
   CORS_ORIGINS=https://habitforge-webapp.vercel.app,http://localhost:5173
   ```
   - `FIREBASE_SERVICE_ACCOUNT_KEY` should be a one-line JSON string for the Firebase service account.
   - If `FIREBASE_SERVICE_ACCOUNT_KEY` is missing, the app falls back to Application Default Credentials.

3. Start the server:
   ```sh
   npm run dev
   ```

## API Endpoints

- `GET /api/habits` — Get all habits for the authenticated user
- `POST /api/habits` — Add a new habit (body: `{ name }`)
- `DELETE /api/habits/:id` — Delete a habit by ID
- `PATCH /api/habits/:id` — Update habit completion (body: `{ completed }`)

## Auth

- Send the Firebase ID token in the `Authorization: Bearer <token>` header for all requests.
