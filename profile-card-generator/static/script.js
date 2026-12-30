/**
 * User Profile Card Generator — Vanilla JavaScript Client
 *
 * Security notes:
 * - Every user-supplied value (name, bio, error text, JSON) is rendered
 *   strictly via textContent / createTextNode.
 * - innerHTML, outerHTML, insertAdjacentHTML, and document.write are never used.
 * - Dynamic image URLs are accepted only if they start with https://.
 */

(function () {
  "use strict";

  const form = document.getElementById("profileForm");
  const nameInput = document.getElementById("nameInput");
  const bioInput = document.getElementById("bioInput");
  const imageUrlInput = document.getElementById("imageUrlInput");

  const bioCounter = document.getElementById("bioCounter");
  const maxBioLength = Number(bioCounter?.dataset?.maxLength) || 250;

  const nameError = document.getElementById("nameError");
  const bioError = document.getElementById("bioError");
  const imageUrlError = document.getElementById("imageUrlError");
  const formBanner = document.getElementById("formBanner");

  const submitBtn = document.getElementById("submitBtn");
  const submitBtnText = document.getElementById("submitBtnText");
  const submitSpinner = submitBtn.querySelector(".btn-spinner");
  const resetBtn = document.getElementById("resetBtn");
  const headerResetBtn = document.getElementById("headerResetBtn");
  const fillValidBtn = document.getElementById("fillValidBtn");
  const fillHtmlBtn = document.getElementById("fillHtmlBtn");

  const stageStatus = document.getElementById("stageStatus");
  const emptyState = document.getElementById("emptyState");
  const loadingState = document.getElementById("loadingState");
  const errorState = document.getElementById("errorState");
  const errorStatusLabel = document.getElementById("errorStatusLabel");
  const errorSummaryText = document.getElementById("errorSummaryText");
  const errorDetailList = document.getElementById("errorDetailList");
  const cardContainer = document.getElementById("cardContainer");

  const responseDetails = document.getElementById("responseDetails");
  const responseCodeMeta = document.getElementById("responseCodeMeta");
  const jsonOutput = document.getElementById("jsonOutput");
  const copyJsonBtn = document.getElementById("copyJsonBtn");

  let lastResponseJson = "";

  const SAMPLE_IMAGE_URL =
    window.location.protocol === "https:"
      ? `${window.location.origin}/static/sample-avatar.jpg`
      : "https://avatars.githubusercontent.com/u/583231?v=4";

  function clearChildren(element) {
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
  }

  function updateBioCounter() {
    const count = bioInput.value.trim().length;
    bioCounter.textContent = `${count} / ${maxBioLength}`;
    bioCounter.classList.toggle("is-over-limit", count > maxBioLength);
  }

  function clearFieldErrors() {
    const pairs = [
      [nameInput, nameError],
      [bioInput, bioError],
      [imageUrlInput, imageUrlError],
    ];
    for (const [input, errorEl] of pairs) {
      input.classList.remove("is-invalid");
      input.removeAttribute("aria-invalid");
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
    formBanner.textContent = "";
    formBanner.classList.remove("is-success");
    formBanner.hidden = true;
  }

  function applyFieldErrors(errors) {
    const mapping = {
      name: [nameInput, nameError],
      bio: [bioInput, bioError],
      imageUrl: [imageUrlInput, imageUrlError],
    };

    for (const [fieldKey, message] of Object.entries(errors || {})) {
      const target = mapping[fieldKey];
      if (!target || typeof message !== "string") continue;
      const [input, errorEl] = target;
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  function showBanner(message, isSuccess) {
    formBanner.textContent = message;
    formBanner.classList.toggle("is-success", Boolean(isSuccess));
    formBanner.hidden = false;
  }

  function setStageMode(mode) {
    emptyState.hidden = mode !== "empty";
    loadingState.hidden = mode !== "loading";
    errorState.hidden = mode !== "error";
    cardContainer.hidden = mode !== "card";

    stageStatus.classList.remove("is-success", "is-error");
  }

  function setSubmitting(isLoading) {
    submitBtn.disabled = isLoading;
    resetBtn.disabled = isLoading;
    headerResetBtn.disabled = isLoading;
    fillValidBtn.disabled = isLoading;
    fillHtmlBtn.disabled = isLoading;
    submitSpinner.hidden = !isLoading;
    submitBtnText.textContent = isLoading ? "Generating..." : "Generate Profile";
  }

  function updateJsonInspector(statusCode, payload) {
    const formatted = JSON.stringify(payload, null, 2);
    lastResponseJson = formatted;
    jsonOutput.textContent = formatted;
    responseCodeMeta.textContent = `HTTP ${statusCode}`;
    copyJsonBtn.disabled = false;
  }

  function computeInitials(name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function isSafeHttpsUrl(url) {
    if (typeof url !== "string" || !url.startsWith("https://")) {
      return false;
    }
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }

  /**
   * Build the profile card strictly from the server JSON response
   * using safe DOM APIs and textContent.
   */
  function renderProfileCard(profile) {
    clearChildren(cardContainer);

    const card = document.createElement("article");
    card.className = "profile-card";

    const accentBar = document.createElement("div");
    accentBar.className = "profile-card-accent";
    card.appendChild(accentBar);

    const inner = document.createElement("div");
    inner.className = "profile-card-inner";

    // Header: Avatar + Name
    const header = document.createElement("div");
    header.className = "profile-card-header";

    const avatarFrame = document.createElement("div");
    avatarFrame.className = "profile-avatar-frame";

    const fallback = document.createElement("span");
    fallback.className = "profile-avatar-fallback";
    fallback.textContent = computeInitials(profile.name);
    fallback.setAttribute("aria-hidden", "true");

    const fallbackNote = document.createElement("p");
    fallbackNote.className = "profile-fallback-note";
    fallbackNote.hidden = true;

    if (isSafeHttpsUrl(profile.imageUrl)) {
      const img = document.createElement("img");
      img.className = "profile-avatar-img";
      img.src = profile.imageUrl;
      img.alt = `Portrait of ${profile.name}`;
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";

      img.addEventListener("error", () => {
        img.hidden = true;
        avatarFrame.appendChild(fallback);
        fallbackNote.textContent =
          "The HTTPS image URL passed validation, but the remote image could not be loaded. Showing initials instead.";
        fallbackNote.hidden = false;
      });

      avatarFrame.appendChild(img);
    } else {
      avatarFrame.appendChild(fallback);
    }

    const identity = document.createElement("div");
    identity.className = "profile-identity";

    const kicker = document.createElement("p");
    kicker.className = "profile-kicker";
    kicker.textContent = "Verified profile";

    const nameEl = document.createElement("h3");
    nameEl.className = "profile-name";
    nameEl.textContent = profile.name;

    identity.appendChild(kicker);
    identity.appendChild(nameEl);

    header.appendChild(avatarFrame);
    header.appendChild(identity);
    inner.appendChild(header);

    // Bio (strictly plain text via textContent)
    const bioLabel = document.createElement("p");
    bioLabel.className = "profile-bio-label";
    bioLabel.textContent = "Bio";

    const bioEl = document.createElement("p");
    bioEl.className = "profile-bio";
    bioEl.textContent = profile.bio;

    inner.appendChild(bioLabel);
    inner.appendChild(bioEl);
    inner.appendChild(fallbackNote);

    // Clean unboxed metadata footer
    const footer = document.createElement("div");
    footer.className = "profile-card-footer";

    const charMeta = document.createElement("span");
    charMeta.className = "profile-meta-mono";
    const resolvedLength =
      typeof profile.bioLength === "number" ? profile.bioLength : profile.bio.length;
    const resolvedMax =
      typeof profile.maxBioLength === "number" ? profile.maxBioLength : maxBioLength;
    charMeta.textContent = `${resolvedLength} / ${resolvedMax} chars`;

    const sep = document.createElement("span");
    sep.textContent = "·";
    sep.setAttribute("aria-hidden", "true");

    const sourceMeta = document.createElement("span");
    sourceMeta.textContent = "HTTPS image verified";

    footer.appendChild(charMeta);
    footer.appendChild(sep);
    footer.appendChild(sourceMeta);

    inner.appendChild(footer);
    card.appendChild(inner);
    cardContainer.appendChild(card);

    setStageMode("card");
    stageStatus.textContent = "HTTP 200 · Validated";
    stageStatus.classList.add("is-success");
  }

  function renderErrorState(statusCode, summary, errors) {
    clearChildren(errorDetailList);
    errorStatusLabel.textContent = `HTTP ${statusCode} · Validation failed`;
    errorSummaryText.textContent = summary;

    const entries = Object.entries(errors || {});
    if (entries.length > 0) {
      for (const [field, msg] of entries) {
        if (typeof msg !== "string") continue;
        const li = document.createElement("li");
        const fieldLabel = document.createElement("strong");
        fieldLabel.textContent = `${field}: `;
        li.appendChild(fieldLabel);
        li.appendChild(document.createTextNode(msg));
        errorDetailList.appendChild(li);
      }
      errorDetailList.hidden = false;
    } else {
      errorDetailList.hidden = true;
    }

    setStageMode("error");
    stageStatus.textContent = `HTTP ${statusCode} · Invalid input`;
    stageStatus.classList.add("is-error");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    clearFieldErrors();

    const payload = {
      name: nameInput.value,
      bio: bioInput.value,
      imageUrl: imageUrlInput.value,
    };

    setSubmitting(true);
    setStageMode("loading");
    stageStatus.textContent = "Sending POST /profile...";

    try {
      const response = await fetch("/profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      let data = null;
      try {
        data = await response.json();
      } catch {
        data = {
          error: "Server returned an unreadable response.",
        };
      }

      updateJsonInspector(response.status, data);

      if (!response.ok) {
        const errorMessage =
          data && typeof data.error === "string"
            ? data.error
            : `Request failed with status ${response.status}.`;
        const fieldErrors =
          data && data.errors && typeof data.errors === "object"
            ? data.errors
            : {};

        applyFieldErrors(fieldErrors);
        showBanner(errorMessage, false);
        renderErrorState(response.status, errorMessage, fieldErrors);
        return;
      }

      if (!data || !data.profile) {
        const msg = "Server response did not include profile data.";
        showBanner(msg, false);
        renderErrorState(response.status, msg, {});
        return;
      }

      showBanner("Profile validated by server and rendered safely as plain text.", true);
      renderProfileCard(data.profile);
    } catch {
      const networkError =
        "Unable to reach the Flask server. Ensure the backend is running and try again.";
      updateJsonInspector(0, { error: networkError });
      showBanner(networkError, false);
      renderErrorState("Error", networkError, {});
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    form.reset();
    clearFieldErrors();
    clearChildren(cardContainer);
    clearChildren(errorDetailList);
    updateBioCounter();

    lastResponseJson = "";
    jsonOutput.textContent =
      "Submit the form to inspect the JSON payload returned by the backend.";
    responseCodeMeta.textContent = "No request sent";
    responseDetails.open = false;
    copyJsonBtn.disabled = true;
    copyJsonBtn.textContent = "Copy JSON";

    setStageMode("empty");
    stageStatus.textContent = "Awaiting submission";
    nameInput.focus();
  }

  function fillValidSample() {
    clearFieldErrors();
    nameInput.value = "Elena Vance";
    bioInput.value =
      "Full-stack software engineer focused on accessible web interfaces, reliable Python APIs, and clean system design.";
    imageUrlInput.value = SAMPLE_IMAGE_URL;
    updateBioCounter();
  }

  function fillHtmlSafetySample() {
    clearFieldErrors();
    nameInput.value = "Alex Mercer";
    bioInput.value =
      "Testing plain-text safety: <b>hello</b> <script>alert('xss')</script> & <i>italic text</i> should appear literally.";
    imageUrlInput.value = SAMPLE_IMAGE_URL;
    updateBioCounter();
  }

  async function handleCopyJson() {
    if (!lastResponseJson) return;
    try {
      await navigator.clipboard.writeText(lastResponseJson);
      copyJsonBtn.textContent = "Copied";
      window.setTimeout(() => {
        copyJsonBtn.textContent = "Copy JSON";
      }, 1600);
    } catch {
      copyJsonBtn.textContent = "Select & copy";
    }
  }

  bioInput.addEventListener("input", updateBioCounter);
  form.addEventListener("submit", handleSubmit);
  resetBtn.addEventListener("click", handleReset);
  headerResetBtn.addEventListener("click", handleReset);
  fillValidBtn.addEventListener("click", fillValidSample);
  fillHtmlBtn.addEventListener("click", fillHtmlSafetySample);
  copyJsonBtn.addEventListener("click", handleCopyJson);

  updateBioCounter();
})();
