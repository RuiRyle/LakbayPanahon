const form = document.getElementById("studentRegisterForm");
const tracker = document.getElementById("studentSignupProgress");
const bar = document.getElementById("studentSignupProgressBar");
const count = document.getElementById("studentSignupProgressCount");
const { studentPassword, studentConfirmPassword } = form.elements;

function updateProgress() {
    const sections = [...form.querySelectorAll(".register-form-group:not([hidden])")];
    let ready = 0;
    for (const section of sections) {
        const fields = [...section.querySelectorAll(":is(input, select)[required]:not(:disabled)")];
        const valid = fields.every(field => field.validity.valid && field.value.trim());
        const passwordsMatch = !section.contains(studentConfirmPassword)
            || studentConfirmPassword.disabled
            || studentPassword.value === studentConfirmPassword.value;
        const complete = valid && passwordsMatch;
        section.classList.toggle("register-group-ready", complete);
        if (complete) ready += 1;
    }

    bar.max = sections.length;
    bar.value = ready;
    bar.setAttribute("aria-valuetext", `${ready} of ${sections.length} sections ready`);
    count.value = `${ready} of ${sections.length} ready`;
}

form.addEventListener("input", updateProgress);
form.addEventListener("change", updateProgress);
window.addEventListener("pageshow", updateProgress);
new MutationObserver(updateProgress).observe(form, {
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "readonly", "hidden", "required"]
});
updateProgress();
tracker.hidden = false;
