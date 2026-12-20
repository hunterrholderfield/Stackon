// stackon.ai/mobile only: makes Deny and Approve in the phone illustration work, as a scripted demonstration.
// Deny: the request is refused, then asked again. Approve: the command "runs" (fixed sample output), the agent
// reports back, and the demonstration starts over. Nothing is executed and nothing leaves the page.
// Without this file the phone is a still picture. Styles are in mobile.css.
(() => {
  const phone = document.querySelector(".mb-phone");
  if (!phone) return;
  const ask = phone.querySelector(".mb-ask");
  const title = ask.querySelector(".mb-ask-title");
  const command = ask.querySelector(".mb-ask-cmd");
  const run = phone.querySelector(".mb-run");
  const output = phone.querySelector(".mb-out");
  const result = phone.querySelector(".mb-result");
  const announce = document.querySelector(".mb-announce");
  const asked = { title: title.textContent, command: command.textContent };
  const OUTPUT = ["Bundling 214 modules…", "dist/index.js  182 kB", "Done in 1.8s"];
  let timers = [];
  const later = (ms, work) => timers.push(setTimeout(work, ms));

  // The generator writes plain text; only a page that can run the demonstration gets real buttons.
  const buttons = [...ask.querySelectorAll("[data-act]")].map((label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = label.className;
    button.dataset.act = label.dataset.act;
    button.textContent = label.textContent;
    label.replaceWith(button);
    return button;
  });
  document.querySelector(".mb-hint").hidden = false;

  const prompt = (focus) => {
    timers.forEach(clearTimeout);
    timers = [];
    delete ask.dataset.state;
    title.textContent = asked.title;
    command.textContent = asked.command;
    run.hidden = true;
    result.hidden = true;
    output.replaceChildren();
    ask.hidden = false;
    announce.textContent = `${asked.title}: ${asked.command}`;
    // Return focus only if it was lost when the buttons went away, not if the visitor has moved on.
    if (focus && (document.activeElement === document.body || phone.contains(document.activeElement))) buttons.find((button) => button.dataset.act === focus)?.focus({ preventScroll: true });
  };

  const deny = () => {
    const keepFocus = phone.contains(document.activeElement);
    ask.dataset.state = "denied";
    title.textContent = "Permission denied";
    command.textContent = "The agent needs this permission to continue. Asking again…";
    announce.textContent = `${title.textContent}. ${command.textContent}`;
    later(2800, () => prompt(keepFocus ? "deny" : null));
  };

  const approve = () => {
    const keepFocus = phone.contains(document.activeElement);
    ask.hidden = true;
    run.hidden = false;
    announce.textContent = `Approved. Running ${asked.command}.`;
    OUTPUT.forEach((line, at) =>
      later(600 + at * 750, () => {
        const row = document.createElement(at === OUTPUT.length - 1 ? "b" : "span");
        row.textContent = line;
        output.append(row, "\n");
      }),
    );
    const finished = 600 + OUTPUT.length * 750;
    later(finished, () => {
      result.hidden = false;
      announce.textContent = result.textContent;
    });
    later(finished + 5200, () => prompt(keepFocus ? "approve" : null));
  };

  ask.addEventListener("click", (event) => {
    const act = event.target.closest("button")?.dataset.act;
    if (act === "deny") deny();
    if (act === "approve") approve();
  });
})();
