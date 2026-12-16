import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';

/**
 * "Send to" controls of the Image Editor window. `send` is the object returned by `useImageSend`.
 * Both buttons only stage the picture in the other workspace; Estimate and Generate stay there.
 */
export function ImageEditSendSection({ ready, busy, send }) {
  const locked = !ready || busy;
  return (
    <Collapsible title="Send to" storageKey="imageEditor.send">
      <div className="bb-ie__group">
        <div className="bb-ie__row">
          <button
            type="button"
            className="bb-ie__btn"
            disabled={locked}
            onClick={send.sendToGeneration}
            {...helpProps('imageEdit.sendGeneration')}
          >
            Send to Generation
          </button>
          <button
            type="button"
            className="bb-ie__btn"
            disabled={locked}
            onClick={send.sendToMeshy}
            {...helpProps('imageEdit.sendMeshy')}
          >
            Send to Meshy
          </button>
          <button
            type="button"
            className="bb-ie__btn"
            disabled={locked}
            onClick={send.sendToTripo}
          >
            Send to Tripo
          </button>
          <button
            type="button"
            className="bb-ie__btn"
            disabled={locked}
            onClick={send.sendToWhiteboard}
          >
            Send to Whiteboard
          </button>
        </div>
      </div>
    </Collapsible>
  );
}
