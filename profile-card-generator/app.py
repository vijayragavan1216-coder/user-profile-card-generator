"""
User Profile Card Generator - Flask Backend
VirtualWorks Full Stack Development Internship Task

Provides:
- GET  /         Serves the HTML5/CSS3/Vanilla JS frontend
- POST /profile  Validates JSON profile input and returns sanitized profile JSON
"""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import urlparse

from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import HTTPException

MAX_NAME_LENGTH = 80
MAX_BIO_LENGTH = 250
MAX_IMAGE_URL_LENGTH = 2048

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024  # 16 KB request limit
app.config["JSON_SORT_KEYS"] = False


def is_valid_https_url(value: str) -> bool:
    """Return True only if value is a well-formed https:// URL with a hostname."""
    if not value or len(value) > MAX_IMAGE_URL_LENGTH:
        return False
    if any(ch.isspace() for ch in value):
        return False
    if not value.lower().startswith("https://"):
        return False

    try:
        parsed = urlparse(value)
    except ValueError:
        return False

    if parsed.scheme.lower() != "https":
        return False
    if not parsed.netloc or not parsed.hostname:
        return False
    if parsed.username is not None or parsed.password is not None:
        return False
    return True


def validate_profile_payload(payload: Any) -> tuple[dict[str, Any] | None, dict[str, str]]:
    """
    Validate a submitted profile payload dictionary.

    Returns (cleaned_profile, field_errors).
    When field_errors is non-empty, cleaned_profile is None.
    """
    errors: dict[str, str] = {}

    if not isinstance(payload, dict):
        return None, {"payload": "Request body must be a valid JSON object."}

    raw_name = payload.get("name")
    raw_bio = payload.get("bio")
    # Accept imageUrl (primary) or image_url (snake_case fallback)
    raw_image_url = payload.get("imageUrl") if "imageUrl" in payload else payload.get("image_url")

    # Validate name
    if raw_name is None or not isinstance(raw_name, str):
        errors["name"] = "Name is required and must be a text value."
        name = ""
    else:
        name = raw_name.strip()
        if not name:
            errors["name"] = "Name must not be empty."
        elif len(name) > MAX_NAME_LENGTH:
            errors["name"] = f"Name must be {MAX_NAME_LENGTH} characters or fewer."

    # Validate bio
    if raw_bio is None or not isinstance(raw_bio, str):
        errors["bio"] = "Bio is required and must be a text value."
        bio = ""
    else:
        bio = raw_bio.strip()
        if not bio:
            errors["bio"] = "Bio must not be empty."
        elif len(bio) > MAX_BIO_LENGTH:
            errors["bio"] = (
                f"Bio must not exceed {MAX_BIO_LENGTH} characters "
                f"(received {len(bio)})."
            )

    # Validate imageUrl
    if raw_image_url is None or not isinstance(raw_image_url, str):
        errors["imageUrl"] = "Image URL is required and must start with https://."
        image_url = ""
    else:
        image_url = raw_image_url.strip()
        if not image_url:
            errors["imageUrl"] = "Image URL must not be empty."
        elif not image_url.startswith("https://"):
            if image_url.lower().startswith("https://"):
                errors["imageUrl"] = "Image URL must start with lowercase https://."
            else:
                errors["imageUrl"] = "Image URL must start with https://."
        elif not is_valid_https_url(image_url):
            errors["imageUrl"] = "Image URL must be a valid https:// address with a domain name."

    if errors:
        return None, errors

    cleaned_profile: dict[str, Any] = {
        "name": name,
        "bio": bio,
        "imageUrl": image_url,
        "bioLength": len(bio),
        "maxBioLength": MAX_BIO_LENGTH,
    }
    return cleaned_profile, {}


@app.after_request
def add_security_headers(response):
    """Apply baseline security headers to all responses."""
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' https:; "
        "connect-src 'self'; "
        "base-uri 'self'; "
        "form-action 'self'; "
        "object-src 'none';"
    )
    return response


@app.route("/", methods=["GET"])
def index():
    """Render the main profile card generator page."""
    return render_template("index.html", max_bio_length=MAX_BIO_LENGTH)


@app.route("/profile", methods=["POST"])
def create_profile():
    """
    Validate submitted profile data and return JSON.

    Expected JSON body:
    {
        "name": "Ada Lovelace",
        "bio": "Mathematician and computing pioneer.",
        "imageUrl": "https://example.com/avatar.jpg"
    }
    """
    if not request.is_json:
        return (
            jsonify(
                {
                    "error": "Content-Type must be application/json with a valid JSON body.",
                    "errors": {
                        "payload": "Content-Type must be application/json with a valid JSON body."
                    },
                }
            ),
            400,
        )

    payload = request.get_json(silent=True)
    if payload is None:
        return (
            jsonify(
                {
                    "error": "Malformed JSON payload. Please check your request body.",
                    "errors": {
                        "payload": "Malformed JSON payload. Please check your request body."
                    },
                }
            ),
            400,
        )

    cleaned_profile, field_errors = validate_profile_payload(payload)
    if field_errors or cleaned_profile is None:
        first_message = next(iter(field_errors.values()))
        if len(field_errors) > 1:
            summary = f"{len(field_errors)} fields need attention: {first_message}"
        else:
            summary = first_message
        return jsonify({"error": summary, "errors": field_errors}), 400

    return jsonify({"message": "Profile generated successfully.", "profile": cleaned_profile}), 200


@app.errorhandler(400)
def handle_bad_request(err: HTTPException):
    return jsonify({"error": err.description or "Bad request."}), 400


@app.errorhandler(404)
def handle_not_found(_err: HTTPException):
    if request.path.startswith("/profile"):
        return jsonify({"error": "Endpoint not found."}), 404
    return render_template("index.html", max_bio_length=MAX_BIO_LENGTH), 404


@app.errorhandler(405)
def handle_method_not_allowed(_err: HTTPException):
    return jsonify({"error": "Method not allowed for this endpoint."}), 405


@app.errorhandler(413)
def handle_payload_too_large(_err: HTTPException):
    return jsonify({"error": "Request body exceeds the 16 KB limit."}), 413


@app.errorhandler(500)
def handle_internal_error(_err: HTTPException):
    return jsonify({"error": "An unexpected server error occurred."}), 500


if __name__ == "__main__":
    debug_enabled = os.environ.get("FLASK_DEBUG", "0").lower() in ("1", "true", "yes")
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=debug_enabled)
