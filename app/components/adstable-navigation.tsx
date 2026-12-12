import {useNavigate} from "react-router";

const sections = [
  {name: "Home", icon: "home", to: "/"},
  {name: "Reports", icon: "chart-vertical", to: "/?view=reports"},
  {name: "Settings", icon: "settings", to: "/settings"},
  {name: "Help", icon: "question-circle", to: "/?view=help"},
] as const;

export function AdsTableNavigation({active}: {active: (typeof sections)[number]["name"]}) {
  const navigate = useNavigate();

  return (
    <s-stack direction="inline" justifyContent="end">
      <s-button-group gap="none" accessibilityLabel="AdsTable navigation">
        {sections.map(({name, icon, to}) => (
          <s-button
            key={name}
            icon={icon}
            slot="secondary-actions"
            variant="secondary"
            aria-current={active === name ? "page" : undefined}
            aria-pressed={active === name}
            onClick={() => {
              if (active !== name) {
                void navigate(to, {replace: active === "Settings" || name === "Settings"});
              }
            }}
          >
            {name}
          </s-button>
        ))}
      </s-button-group>
    </s-stack>
  );
}
