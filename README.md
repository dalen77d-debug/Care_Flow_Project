# CareFlow

CareFlow is a full-stack hospital appointment and queue management system.
It provides role-based dashboards and workflows for patients, doctors,
receptionists, and administrators.

## Technology

| Area | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Tailwind CSS 3, Recharts, Lucide |
| Backend | Node.js, Express 4, Mongoose 8 |
| Database | MongoDB |
| Authentication | JWT stored in an HTTP-only cookie |
| Validation and security | Zod, Helmet, CORS, bcrypt, MongoDB query sanitization, rate limiting |
| Tests | Jest, Supertest, mongodb-memory-server |

## Main capabilities

### Patient

- Register and sign in
- Browse departments and doctors
- View doctor details and available appointment slots
- Book, view, reschedule, or cancel appointments
- Track live queue position and notifications
- Update permitted profile fields and change passwords

### Doctor

- View a role-specific dashboard and appointment list
- Open appointment details
- Complete or update appointments according to the status workflow
- View and edit the doctor schedule
- View personal queue entries and update profile information

### Receptionist

- Register walk-in patients and search existing patients
- Check in confirmed appointments
- Manage the queue and call the next patient
- View reception dashboard statistics
- Receive and view notifications

### Administrator

- Manage doctors, departments, receptionists, patients, and other users
- Review, confirm, reject, cancel, reschedule, or reopen appointments
- Call queue entries and control operational settings
- View live dashboards and activity logs
- Generate appointment, patient, doctor, department, cancellation, and queue reports
- Export reports as formula-safe CSV files

## Project structure

```text
careflow/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── lib/
│   │   ├── pages/
│   │   │   ├── admin/
│   │   │   ├── doctor/
│   │   │   ├── patient/
│   │   │   ├── public/
│   │   │   ├── reception/
│   │   │   └── shared/
│   │   ├── api/
│   │   └── App.jsx
│   └── package.json
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   ├── tests/
│   └── package.json
└── README.md
```

## Prerequisites

- Node.js and npm
- MongoDB
- A MongoDB replica set because booking and queue operations use transactions

MongoDB Atlas can be used directly. For a local Windows installation, start
MongoDB and initialize a one-node replica set in a MongoDB shell:

```powershell
mongod --replSet rs0
mongosh --eval "rs.initiate()"
```

Keep `MONGO_URI` aligned with the replica-set name.

## Environment configuration

Copy the examples into local `.env` files:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

### Server variables

| Variable | Purpose | Default/example |
|---|---|---|
| `NODE_ENV` | Runtime mode | `development` |
| `PORT` | API port | `5000` |
| `MONGO_URI` | MongoDB connection URI | `mongodb://127.0.0.1:27017/careflow?replicaSet=rs0` |
| `JWT_SECRET` | Signing secret; at least 32 characters | Required |
| `JWT_EXPIRES_IN` | JWT lifetime | `1d` |
| `CLIENT_ORIGIN` | Allowed browser origin | `http://localhost:5173` |
| `TRUST_PROXY` | Express trusted-proxy setting | `1` |
| `BCRYPT_ROUNDS` | Password hashing rounds | `12` |
| `CANCELLATION_CUTOFF_HOURS` | Patient cancellation cutoff | `24` |
| `QUEUE_POLICY` | Queue numbering policy | `on_check_in` |
| `HOSPITAL_TIMEZONE` | IANA timezone for dates and slots | `Asia/Phnom_Penh` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for profile pictures | Required for uploads |
| `CLOUDINARY_API_KEY` | Cloudinary API key (server only) | Required for uploads |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (server only) | Required for uploads |
| `SEED_ADMIN_EMAIL` | Seed administrator email | `admin@careflow.local` |
| `SEED_ADMIN_PASSWORD` | Seed administrator password | Change this before seeding |

The server refuses to start if `MONGO_URI` or `JWT_SECRET` is missing, and
rejects JWT secrets shorter than 32 characters.
Create a Cloudinary account, copy its cloud name, API key, and API secret from
the Cloudinary Console into `server/.env`, then restart the API. Profile picture
uploads require all three values. Keep the API secret on the server; never add
it to the client environment.

### Client variables

| Variable | Purpose |
|---|---|
| `VITE_API_PROXY` | Express API target used by the Vite development proxy |
| `VITE_API_URL` | Optional production API URL |

The development proxy forwards `/api` to `http://127.0.0.1:5000` by default.

## Installation and startup

Open two terminals.

### API

```powershell
cd server
npm install
npm run seed
npm run dev
```

`npm run seed` creates the seed departments, an initial setting document, and
the configured administrator account if they do not already exist.

The API starts at `http://localhost:5000`. Verify it with:

```powershell
curl http://localhost:5000/api/health
```

The health response contains database connection status.

### Web client

```powershell
cd client
npm install
npm run dev
```

The frontend starts at `http://localhost:5173`.

For a production build:

```powershell
cd client
npm run build
```

The static output is written to `client/dist`.

## Routes

The frontend exposes these main route groups:

| Route | Intended role |
|---|---|
| `/login`, `/register` | Public |
| `/departments`, `/doctors`, `/doctors/:id` | Public |
| `/patient/*` | Patient |
| `/doctor/*` | Doctor |
| `/receptionist/*` | Receptionist |
| `/admin/*` | Administrator |
| `/change-password` | Any authenticated user |

Protected routes validate the authenticated role and redirect users to the
route appropriate for their account. Staff with a temporary password must
change it before continuing.

## API overview

All API routes are mounted below `/api`.

| Area | Base route | Purpose |
|---|---|---|
| Authentication | `/api/auth` | Register, login, logout, session, self-profile, profile-picture upload/removal, password change |
| Users | `/api/users` | User administration and password management |
| Bulk imports | `/api/imports` | Admin-only CSV/XLSX preview and confirmed imports |
| Administration | `/api/admin` | Settings and activity logs |
| Departments | `/api/departments` | Department listing and management |
| Doctors | `/api/doctors` | Doctor directory and doctor management |
| Patients | `/api/patients` | Patient records and registration |
| Appointments | `/api/appointments` | Booking, scheduling, status transitions, rescheduling |
| Schedules | `/api/schedules` | Schedules, available slots, and availability |
| Queues | `/api/queues` | Check-in, queue calling, status, summary, and patient position |
| Dashboards | `/api/dashboard` | Role-specific database-backed dashboard data |
| Notifications | `/api/notifications` | Read/unread notifications and unread counts |
| Reports | `/api/reports` | Operational reports and CSV exports |
| Health | `/api/health` | API and database health |

Authentication uses an HTTP-only JWT cookie. The frontend calls
`GET /api/auth/me` to restore the current user and does not store the token
in JavaScript.

## Administrator bulk deletion

Doctor, Receptionist, and Department management pages support selecting records,
reviewing a confirmation, and viewing per-record results. These endpoints require
an authenticated administrator and accept JSON `ids` arrays containing 1–100
unique MongoDB ObjectIds:

| Endpoint | Behavior |
|---|---|
| `POST /api/doctors/bulk-delete` | Archives eligible doctor profiles and login accounts; blocks doctors with upcoming active appointments |
| `POST /api/users/receptionists/bulk-delete` | Archives only receptionist login accounts |
| `POST /api/departments/bulk-delete` | Permanently deletes only unused departments; blocks referenced departments |

Department deletion can be safely replaced with archival by submitting
`{ "ids": ["..."], "action": "archive" }` to the department endpoint. Archived
doctors and receptionists cannot log in, and archived departments are excluded
from normal lists. Admins can view archived doctors and departments with
`?archived=true`, and archived user accounts with `status=deleted`. Medical,
appointment, queue, schedule, and activity history is preserved.

## Administrator bulk imports

The Doctor, Receptionist, and Department management pages include **Add One**,
**Import Multiple**, and **Download CSV Template** actions. Templates contain
the required column headers. Fill one record per row, keep the header names
unchanged, and upload either a `.csv` or `.xlsx` file. The preview is read-only
with respect to MongoDB; records are written only after **Confirm Import**.
Invalid and duplicate rows can be edited or removed before confirming.

The Admin-only API uses multipart form uploads:

| Endpoint | Purpose |
|---|---|
| `POST /api/imports/departments/preview` | Parse and validate department rows |
| `POST /api/imports/departments/confirm` | Revalidate and import department rows |
| `POST /api/imports/doctors/preview` | Parse and validate doctor rows and department names |
| `POST /api/imports/doctors/confirm` | Create doctor users, profiles, and default schedules |
| `POST /api/imports/receptionists/preview` | Parse and validate receptionist rows |
| `POST /api/imports/receptionists/confirm` | Create receptionist accounts |

Preview accepts a `file` field. Confirm accepts the same file plus JSON
`records` and `generatedPasswords` form fields. The server validates records
again at confirmation, limits uploads to 5 MB and 500 rows, processes uploads
in memory without temporary files, and returns per-row results for partial
successes. Doctor profile creation uses a MongoDB transaction.

Temporary passwords in uploaded files are never returned in previews, import
results, or activity logs. If a password cell is blank, the browser generates
a cryptographically random password. A one-time credentials CSV is offered
for successful generated accounts; imported staff must change that password
at first login. Store and distribute that file securely.

The downloadable templates use these columns:

```csv
Department Name,Description,Location,Status
Cardiology,Heart and vascular care,Building A,active
```

```csv
Full Name,Email,Phone,Department,Specialty,License Number,Consultation Fee,Qualifications,Languages,Temporary Password
Dr. Example,doctor@example.test,+1234567890,Cardiology,Cardiology,LIC-EXAMPLE-001,100,MD;MBBS,English;Thai,
```

```csv
Full Name,Email,Phone,Temporary Password
Example Receptionist,receptionist@example.test,+1234567891,
```

Leave `Temporary Password` empty to have the browser generate one securely.
For example, the server can be started in PowerShell with:

```powershell
Set-Location .\server
npm install
npm run dev
```

Start the client in a second terminal:

```powershell
Set-Location .\client
npm install
npm run dev
```

## Scheduling and queue behavior

- Slot and report calculations use `HOSPITAL_TIMEZONE`.
- Past appointment times are not offered.
- Slot booking uses MongoDB transactions and slot-lock documents to reduce
  concurrent booking conflicts.
- Unique database indexes provide the final concurrency guarantee.
- Appointment status changes are stored in status history and activity logs.
- Queue numbers are assigned atomically and are not reused.
- Queue policy `on_check_in` assigns the number during check-in.
- Queue policy `on_confirmation` assigns it when the appointment is confirmed.
- Cancelled appointments are removed from the active queue.

## Testing

Run the backend test suite:

```powershell
cd server
npm test
```

The suite uses an in-memory MongoDB replica set and currently covers
authentication, authorization, security, users and roles, doctors,
departments, patients, appointments, queues, dashboards, notifications,
reports, and CSV exports.

## Security notes

- Use a strong, unique `JWT_SECRET` in every environment.
- Change the seed administrator password and email before seeding a real system.
- Never commit `.env` files or credentials.
- Production deployments should use HTTPS and restrict MongoDB network access.
- Set `TRUST_PROXY` only according to the reverse-proxy setup.
- Set `CLIENT_ORIGIN` to the exact frontend origin allowed by CORS.

## Current frontend workspace

The public, patient, doctor, receptionist, and administrator route groups are
implemented with role guards and dashboard layouts. Shared functionality
includes password changes, notifications, profile menus, status badges,
pagination, modals, empty states, and live queue/dashboards where applicable.
