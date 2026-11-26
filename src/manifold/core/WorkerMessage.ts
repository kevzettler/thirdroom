export enum WorkerMessageType {
  InitializeGameWorker = "initialize-game-worker",
  InitializeRenderWorker = "initialize-render-worker",
}

export interface InitializeGameWorkerMessage {
  type: WorkerMessageType.InitializeGameWorker;
  reviewBuffer?: SharedArrayBuffer;
  renderWorkerMessagePort?: MessagePort;
  renderToGameTripleBufferFlags: Uint8Array;
  mainToGameTripleBufferFlags: Uint8Array;
  gameToMainTripleBufferFlags: Uint8Array;
  gameToRenderTripleBufferFlags: Uint8Array;
}

export interface InitializeRenderWorkerMessage {
  type: WorkerMessageType.InitializeRenderWorker;
  reviewBuffer?: SharedArrayBuffer;
  gameWorkerMessageTarget: MessagePort;
  renderToGameTripleBufferFlags: Uint8Array;
  gameToRenderTripleBufferFlags: Uint8Array;
}
