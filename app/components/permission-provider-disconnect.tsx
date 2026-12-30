import {useEffect, useRef} from "react";

export function PermissionProviderDisconnect({feature, final, onConfirm, onAfterHide}: {
  final: boolean;
  feature: "meta" | "google_ads";
  onConfirm(hide: () => void): void;
  onAfterHide(): void;
}) {
  const modal = useRef<HTMLElementTagNameMap["s-modal"] | null>(null);
  const shown = useRef(false);
  useEffect(() => {
    const element = modal.current;
    if (!element) return;
    const afterHide = (event: Event) => {if (event.target === element) onAfterHide();};
    element.addEventListener("afterhide", afterHide);
    if (!shown.current) {shown.current = true; element.showOverlay();}
    return () => element.removeEventListener("afterhide", afterHide);
  }, [onAfterHide]);
  const name = feature === "meta" ? "Meta" : "Google Ads";
  return <s-modal ref={modal} id="permission-provider-disconnect" heading={final ? `Disconnect ${name} and delete data?` : `Disconnect ${name}?`}>
    {final ? <>
      <s-paragraph>All {name} data stored by AdsTable will be permanently deleted. This action cannot be undone. Your other connections will not be affected.</s-paragraph>
      <s-paragraph>Data previously sent to Shopify Analytics may remain in your reports. Reconnecting may cause previously reported data to be counted twice.</s-paragraph>
    </> :
      <s-paragraph>Review the changes before disconnecting {name}.</s-paragraph>}
    <s-button slot="primary-action" variant="primary" tone="critical" onClick={() => onConfirm(() => {
      if (!modal.current) throw new Error("PERMISSION_SELECTION_NOT_MOUNTED");
      modal.current.hideOverlay();
    })}>{final ? "Disconnect and delete" : "Continue"}</s-button>
    <s-button slot="secondary-actions" commandFor="permission-provider-disconnect" command="--hide">Keep connected</s-button>
  </s-modal>;
}
