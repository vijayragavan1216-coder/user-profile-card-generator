# User Profile Card Generator

A full-stack **User Profile Card Generator** built with **Python Flask**, **HTML5**, **CSS3**, and **Vanilla JavaScript** for the VirtualWorks Full Stack Development internship task.

Users submit a name, bio, and HTTPS image URL through a clean web form. The frontend sends the payload to `POST /profile` as JSON, the Flask backend validates every field on the server, and the UI constructs the resulting profile card strictly from the backend JSON response using safe plain-text DOM rendering (`textContent`).

---

## Features

- **Server-Side JSON API (`POST /profile`)** — Validates all fields on the Flask backend before returning a structured JSON response.
- **Strict Validation Rules** — Rejects empty names, empty bios, bios longer than 250 characters, malformed JSON, and non-`https://` image URLs with HTTP `400 Bad Request`.
- **Safe Plain-Text Rendering (XSS Prevention)** — Never uses `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`. Inputs such as `<b>hello</b>` or `<script>alert(1)</script>` are displayed literally as plain text using `textContent`.
- **Security Headers** — Includes `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and `Referrer-Policy`.
- **Graceful Image Fallback** — Uses `referrerPolicy="no-referrer"` and shows clean initials if a valid `https://` image URL cannot be fetched remotely.
- **Responsive Studio Interface** — Features inline field-level validation errors, a live tabular bio character counter, a loading spinner + skeleton state, a collapsible server JSON response inspector, quick sample buttons, and a full Reset button.
- **Server-First Form Testing** — Native browser blocking is disabled (`novalidate`) so every invalid case exercises the Flask backend directly.

---

## Technologies Used

- **Backend:** Python 3.10+, Flask 3.x
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES2020+)
- **Data Format:** JSON REST API (`application/json`)

---

## Project Structure

```text
profile-card-generator/
├── app.py
├── requirements.txt
├── README.md
├── .gitignore
├── templates/
│   └── index.html
├── static/
│   ├── style.css
│   ├── script.js
│   └── sample-avatar.jpg
└── screenshots/
    ├── valid-submission.png
    └── invalid-submission.png
```

---

## Installation Instructions

1. **Clone the repository:**

   ```bash
   git clone https://github.com/<your-username>/profile-card-generator.git
   cd profile-card-generator
   ```

2. **Create and activate a Python virtual environment:**

   **macOS / Linux:**

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

   **Windows (PowerShell):**

   ```powershell
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   ```

3. **Install dependencies:**

   ```bash
   pip install -r requirements.txt
   ```

---

## How to Run the Flask Application

### Option 1: Direct Python execution

```bash
python app.py
```

By default, the server starts at:

```text
http://127.0.0.1:5000
```

To enable Flask debug mode locally:

```bash
FLASK_DEBUG=1 python app.py
```

### Option 2: Flask CLI

```bash
flask --app app run --port 5000
```

Open `http://127.0.0.1:5000` in your browser.

---

## API Endpoint Documentation

### `GET /`

Serves the `templates/index.html` user interface.

### `POST /profile`

Validates user-submitted profile fields and returns the sanitized JSON profile object used to render the card on the frontend.

#### Request Headers

```http
Content-Type: application/json
Accept: application/json
```

#### Request Body

```json
{
  "name": "Elena Vance",
  "bio": "Full-stack software engineer focused on accessible web interfaces, reliable Python APIs, and clean system design.",
  "imageUrl": "https://cdn.example.com/profiles/elena-vance.jpg"
}
```

*(The endpoint also accepts `image_url` as a snake_case fallback.)*

#### Success Response — `200 OK`

```json
{
  "message": "Profile generated successfully.",
  "profile": {
    "name": "Elena Vance",
    "bio": "Full-stack software engineer focused on accessible web interfaces, reliable Python APIs, and clean system design.",
    "imageUrl": "https://cdn.example.com/profiles/elena-vance.jpg",
    "bioLength": 113,
    "maxBioLength": 250
  }
}
```

#### Validation Error Response — `400 Bad Request`

```json
{
  "error": "3 fields need attention: Name must not be empty.",
  "errors": {
    "name": "Name must not be empty.",
    "bio": "Bio must not exceed 250 characters (received 281).",
    "imageUrl": "Image URL must start with https://."
  }
}
```

#### Quick `curl` Verification

Valid submission (`200 OK`):

```bash
curl -i -X POST http://127.0.0.1:5000/profile \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Elena Vance",
    "bio": "Full-stack developer building reliable APIs.",
    "imageUrl": "https://example.com/avatar.jpg"
  }'
```

Invalid submission (`400 Bad Request`):

```bash
curl -i -X POST http://127.0.0.1:5000/profile \
  -H "Content-Type: application/json" \
  -d '{
    "name": "",
    "bio": "",
    "imageUrl": "http://example.com/avatar.jpg"
  }'
```

---

## Validation Rules

| Field | Rule | Failure Status |
| --- | --- | --- |
| `name` | Required non-empty string after trimming; max `80` characters. | `400 Bad Request` |
| `bio` | Required non-empty string after trimming; max `250` characters. | `400 Bad Request` |
| `imageUrl` | Required valid URL starting strictly with lowercase `https://`, containing a hostname, with no whitespace or embedded credentials. | `400 Bad Request` |
| Request Body | Must be `application/json`, a JSON object (`dict`), and `<= 16 KB`. | `400 Bad Request` / `413 Payload Too Large` |

---

## Security Practices

- **Plain-Text Output (`textContent`):** Both `name` and `bio` are inserted exclusively via `textContent` / `document.createTextNode`. HTML such as `<b>hello</b>` or `<script>alert('xss')</script>` is never parsed as markup.
- **No Unsafe DOM Sinks:** Zero uses of `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`.
- **HTTPS Scheme Enforcement:** Rejects `http://`, `ftp://`, `javascript:`, `data:`, and malformed URLs on both the server and the client before setting `<img src>`.
- **HTTP Security Headers:** Flask attaches `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Test Cases Verified

| Test Case | Input | Expected Result | Status |
| --- | --- | --- | --- |
| Valid submission | Valid name, bio (`<= 250`), `https://` URL | `HTTP 200`, card generated from response JSON | Passed |
| Empty / whitespace name | `""` or `"   "` | `HTTP 400`, `errors.name` returned | Passed |
| Empty / whitespace bio | `""` or `"   \n  "` | `HTTP 400`, `errors.bio` returned | Passed |
| Bio over max length | 251–272 character string | `HTTP 400`, `errors.bio` includes received length | Passed |
| Bio at max length | Exact 250 character string | `HTTP 200`, `bioLength: 250` | Passed |
| Non-HTTPS image URL | `http://`, `ftp://`, `javascript:`, `data:`, malformed `https://` | `HTTP 400`, `errors.imageUrl` returned | Passed |
| HTML / script in bio | `<b>hello</b> <script>alert('xss')</script>` | `HTTP 200`, rendered literally as plain text (`0` child HTML elements) | Passed |
| Reset button | After valid or error state | Clears inputs, errors, counter, card preview, and JSON inspector | Passed |

---

## Screenshots

### Valid Submission (`HTTP 200 OK`)

![Valid profile submission generating a styled profile card from the server JSON response](screenshots/valid-submission.png)

### Invalid Submission (`HTTP 400 Bad Request`)

![Invalid profile submission displaying server-side HTTP 400 validation errors](screenshots/invalid-submission.png)

---

## Preparing for GitHub

To publish this project to a public GitHub repository:

```bash
cd profile-card-generator
git init
git add .
git commit -m "Initial commit: User Profile Card Generator (Flask)"
git branch -M main
git remote add origin https://github.com/<your-username>/profile-card-generator.git
git push -u origin main
```
