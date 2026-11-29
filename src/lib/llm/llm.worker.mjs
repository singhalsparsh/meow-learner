// WebLLM engine worker (stub). The real engine worker is provided by the
// @mlc-ai/web-llm package on devices where the model runs; this placeholder
// keeps the build self-contained and makes engine absence fail gracefully.
self.onmessage = (event) => {
  const message = event.data;
  if (message?.type === "ping") {
    self.postMessage({ type: "pong" });
  }
};
