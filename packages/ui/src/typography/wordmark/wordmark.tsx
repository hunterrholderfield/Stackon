import { createUniqueId, type ComponentProps } from "solid-js"

export function Wordmark(
  props: Pick<ComponentProps<"svg">, "class"> & { fade?: boolean; muted?: boolean; outline?: boolean },
) {
  const mask = createUniqueId()
  const maskGradient = createUniqueId()

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 627.6923 129"
      fill="none"
      classList={{
        [props.class ?? ""]: !!props.class,
        "overflow-visible [&_path]:[vector-effect:non-scaling-stroke]": props.outline,
      }}
    >
      <g opacity={props.muted === false ? 1 : 0.6} class="[[data-color-scheme=dark]_&]:opacity-100">
        <g mask={props.fade === false ? undefined : `url(#${mask})`}>
          <g
            opacity={props.muted === false ? 1 : 0.16 * 0.7}
            fill={props.outline ? "none" : "currentColor"}
            stroke={props.outline ? "currentColor" : undefined}
            stroke-width={props.outline ? 1 : undefined}
          >
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M0 18.4286H73.8462V36.8571H18.4615V55.2857H73.8462V110.5714H0V92.1429H55.3846V73.7143H0V18.4286Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M110.7692 0H129.2308V18.4286H166.1538V36.8571H129.2308V92.1429H166.1538V110.5714H110.7692V36.8571H92.3077V18.4286H110.7692V0Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M184.6154 18.4286H258.4615V110.5714H184.6154V55.2857H240V36.8571H184.6154V18.4286ZM240 73.7143H203.0769V92.1429H240V73.7143Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M350.7692 36.8571H295.3846V92.1429H350.7692V110.5714H276.9231V18.4286H350.7692V36.8571Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M369.2308 0H387.6923V110.5714H369.2308ZM424.6154 18.4286H443.0769V36.8571H424.6154ZM406.1538 36.8571H424.6154V55.2857H406.1538ZM387.6923 55.2857H406.1538V73.7143H387.6923ZM406.1538 73.7143H424.6154V92.1429H406.1538ZM424.6154 92.1429H443.0769V110.5714H424.6154Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M516.9231 36.8571H480V92.1429H516.9231V36.8571ZM535.3846 110.5714H461.5385V18.4286H535.3846V110.5714Z"
            />
            <path
              pathLength={props.outline ? 1 : undefined}
              d="M609.2308 36.8571H572.3077V110.5714H553.8462V18.4286H609.2308V36.8571ZM627.6923 110.5714H609.2308V36.8571H627.6923V110.5714Z"
            />
          </g>
        </g>
      </g>
      <defs>
        <mask id={mask} style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="627.6923" height="129">
          <rect width="627.6923" height="129" fill={`url(#${maskGradient})`} />
        </mask>
        <linearGradient id={maskGradient} x1="313.8462" y1="68" x2="313.8462" y2="129" gradientUnits="userSpaceOnUse">
          <stop stop-color="white" stop-opacity="0.7" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}
