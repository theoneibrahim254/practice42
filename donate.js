const form = document.querySelector("#donation-form");
const amountInput = document.querySelector("#donation-amount");
const phoneInput = document.querySelector("#donation-phone");
const submitButton = document.querySelector("#donation-submit");
const statusMessage = document.querySelector("#donation-status");
const paymentMode = document.querySelector("#payment-mode");
const amountButtons = document.querySelectorAll("[data-amount]");
const amountFormatter = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const minimumDonation = 10;
const maximumDonation = 250000;

let paymentConfig = null;
let requestInProgress = false;

function setFormDisabled(disabled) {
  amountInput.disabled = disabled;
  phoneInput.disabled = disabled;
  amountButtons.forEach((button) => { button.disabled = disabled; });
  submitButton.disabled = disabled || !paymentConfig?.donationsEnabled;
}

function normalizeKenyanPhone(value) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (/^0[17]\d{8}$/.test(compact)) return `254${compact.slice(1)}`;
  if (/^\+?254[17]\d{8}$/.test(compact)) return compact.replace(/^\+/, "");
  return null;
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function readJson(response, fallbackMessage) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(fallbackMessage);
  }
  if (!response.ok) {
    throw new Error(payload?.error || fallbackMessage);
  }
  return payload;
}

async function loadPaymentConfig() {
  try {
    const response = await fetch("/api/mpesa/config", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.status === 404) {
      statusMessage.textContent = "Automated checkout is only available on the Vercel deployment. Use the manual Send Money details above.";
      submitButton.textContent = "Use manual Send Money details";
      return;
    }
    paymentConfig = await readJson(response, "Could not check donation payment availability.");
    if (typeof paymentConfig.donationsEnabled !== "boolean") {
      throw new Error("Donation payment availability could not be confirmed.");
    }

    if (!paymentConfig.donationsEnabled) {
      statusMessage.textContent = "Donations are not open yet while verified charity and payment details are being prepared.";
      submitButton.textContent = "Donations are not open yet";
      return;
    }

    submitButton.disabled = false;
    submitButton.innerHTML = 'Continue with M-Pesa <span aria-hidden="true">→</span>';
    if (paymentConfig.testMode) {
      paymentMode.hidden = false;
      paymentMode.textContent = "Sandbox test mode: use a Daraja test number. No real donation will be charged.";
      statusMessage.textContent = "Sandbox checkout is ready for testing.";
    } else {
      statusMessage.textContent = "Donation checkout is available. Review the recipient and amount on your phone.";
    }
  } catch (error) {
    statusMessage.textContent = error.message;
    submitButton.textContent = "Donation checkout unavailable";
  }
}

amountButtons.forEach((button) => {
  button.addEventListener("click", () => {
    amountInput.value = button.dataset.amount;
    amountInput.setCustomValidity("");
    amountInput.focus();
    amountButtons.forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
    });
  });
});

amountInput.addEventListener("input", () => amountInput.setCustomValidity(""));
phoneInput.addEventListener("input", () => phoneInput.setCustomValidity(""));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (requestInProgress) return;
  if (!paymentConfig?.donationsEnabled) {
    statusMessage.textContent = "Donations are not open yet. Please check back later.";
    return;
  }

  const amount = Number(amountInput.value);
  if (!Number.isSafeInteger(amount) || amount < minimumDonation || amount > maximumDonation) {
    amountInput.setCustomValidity("Enter a whole amount from KSh 10 to KSh 250,000.");
    amountInput.reportValidity();
    return;
  }
  amountInput.setCustomValidity("");

  const phone = normalizeKenyanPhone(phoneInput.value);
  if (!phone) {
    phoneInput.setCustomValidity("Enter a valid Kenyan M-Pesa number, such as 0712 345 678.");
    phoneInput.reportValidity();
    return;
  }
  phoneInput.setCustomValidity("");

  requestInProgress = true;
  let requestMayHaveReachedSafaricom = false;
  setFormDisabled(true);
  submitButton.textContent = "Requesting M-Pesa prompt…";
  statusMessage.textContent = "Connecting to M-Pesa. Please wait.";

  try {
    requestMayHaveReachedSafaricom = true;
    const response = await fetch("/api/mpesa/stkpush", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, phone }),
    });
    if (!response.ok && response.status < 500) {
      requestMayHaveReachedSafaricom = false;
    }
    const payload = await readJson(response, "Could not start the M-Pesa prompt.");
    statusMessage.textContent = `An M-Pesa prompt for KSh ${amountFormatter.format(amount)} is being sent to +${phone}. Check the recipient and amount; never share your PIN.`;
    submitButton.textContent = "Waiting for M-Pesa confirmation…";

    for (let attempt = 0; attempt < 9; attempt += 1) {
      await wait(8000);
      const statusResponse = await fetch("/api/mpesa/status", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderToken: payload.orderToken }),
      });
      const result = await readJson(statusResponse, "Could not check the M-Pesa payment.");

      if (result.status === "paid") {
        requestMayHaveReachedSafaricom = false;
        statusMessage.textContent = `Safaricom confirmed your KSh ${amountFormatter.format(amount)} donation. Keep your M-Pesa message as confirmation.`;
        submitButton.textContent = "Donation confirmed";
        return;
      }
      if (result.status === "failed") {
        requestMayHaveReachedSafaricom = false;
        statusMessage.textContent = "The M-Pesa request was declined or cancelled. You can try again when ready.";
        requestInProgress = false;
        setFormDisabled(false);
        submitButton.innerHTML = 'Continue with M-Pesa <span aria-hidden="true">→</span>';
        return;
      }
      statusMessage.textContent = "Waiting for you to approve the M-Pesa prompt. Check your phone; never share your PIN.";
    }

    statusMessage.textContent = "Confirmation is taking longer than expected. Check your M-Pesa messages before trying again.";
    submitButton.textContent = "Check your M-Pesa messages";
  } catch (error) {
    statusMessage.textContent = requestMayHaveReachedSafaricom
      ? `${error.message} Your prompt may still be active. Check your M-Pesa messages before retrying.`
      : error.message;
    if (!requestMayHaveReachedSafaricom) {
      requestInProgress = false;
      setFormDisabled(false);
      submitButton.innerHTML = 'Continue with M-Pesa <span aria-hidden="true">→</span>';
    } else {
      submitButton.textContent = "Check your M-Pesa messages";
    }
  }
});

loadPaymentConfig();
