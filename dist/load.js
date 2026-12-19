const otherTask = () => new Promise((resolve) => setTimeout(resolve, 0));
async function loadCanvas() {
  await import("@excalidraw/excalidraw/base");
  await otherTask();
  await import("./chunks/excal-B9VCWE94.js");
  await otherTask();
  return import("./index.js");
}
export {
  loadCanvas
};
//# sourceMappingURL=load.js.map
