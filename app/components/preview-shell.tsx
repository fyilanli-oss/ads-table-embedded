import type {ReactNode} from "react";

type PreviewShellProps = {
  heading: string;
  sectionHeading: string;
  children: ReactNode;
};

export function PreviewShell({heading, sectionHeading, children}: PreviewShellProps) {
  return (
    <s-page heading={heading}>
      <s-section heading={sectionHeading}>
        <s-paragraph>{children}</s-paragraph>
      </s-section>
    </s-page>
  );
}
