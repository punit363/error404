import {
  confirmOwnership,
  normalizeOwnerName,
  readOwnership,
  saveOwnership,
} from "./ownership.js";

const summary = document.querySelector("#ownership-summary");
const missing = document.querySelector("#ownership-missing");
const confirm = document.querySelector("#confirm-possession");
const receipt = document.querySelector("#possession-receipt");
const status = document.querySelector("#checkout-status");
const introduction = document.querySelector("#checkout-introduction");
const nameInput = document.querySelector("#checkout-name");
const nameError = document.querySelector("#checkout-name-error");
let recoveringName = location.hash === "#name-needed";

function render() {
  const ownership = recoveringName ? null : readOwnership();
  summary.hidden = !ownership;
  missing.hidden = Boolean(ownership);
  if (!ownership) {
    introduction.textContent = "The final page of The Last Correspondent.";
    return;
  }
  document.querySelector("#checkout-owner").textContent = ownership.name;
  introduction.textContent = "The machine has accepted your name.";
  confirm.hidden = ownership.confirmed;
  receipt.hidden = !ownership.confirmed;
}

confirm.addEventListener("click", () => {
  confirmOwnership();
  render();
  status.textContent =
    "Possession confirmed in this fictional story. It has your name now.";
});

document
  .querySelector("#ownership-recovery-form")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    const name = normalizeOwnerName(nameInput.value);
    if (!name) {
      nameError.textContent =
        "Choose a name or alias using the characters listed above.";
      nameInput.setAttribute("aria-invalid", "true");
      nameInput.focus();
      return;
    }
    nameInput.removeAttribute("aria-invalid");
    nameError.textContent = "";
    const persisted = saveOwnership(name);
    recoveringName = false;
    if (persisted && location.hash === "#name-needed")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    render();
    status.textContent =
      "Your chosen name is on this page. You can complete the fictional checkout.";
    confirm.focus();
  });

render();
if (recoveringName) document.querySelector("#ownership-recovery").open = true;
