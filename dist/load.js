const otherTask = () => new Promise((resolve) => setTimeout(resolve, 0));
async function loadCanvas() {
  await import("@excalidraw/excalidraw/base");
  await otherTask();
  await import("./chunks/excal-t4QM6agk.js");
  await otherTask();
  return import("./index.js");
}
export {
  loadCanvas
};
//# sourceMappingURL=load.js.map
