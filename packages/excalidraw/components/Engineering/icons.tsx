import clsx from "clsx";
import React from "react";

type Opts = {
  width?: number;
  height?: number;
  mirror?: true;
} & React.SVGProps<SVGSVGElement>;

const createIcon = (d: string | React.ReactNode, opts: number | Opts = 512) => {
  const {
    width = 512,
    height = width,
    mirror,
    style,
    ...rest
  } = typeof opts === "number" ? ({ width: opts } as Opts) : opts;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      className={clsx({ "rtl-mirror": mirror })}
      style={style}
      {...rest}
    >
      {typeof d === "string" ? <path fill="currentColor" d={d} /> : d}
    </svg>
  );
};

const tablerIconProps: Opts = {
  width: 24,
  height: 24,
  fill: "none",
  strokeWidth: 2,
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const arrowheadPreviewIconProps: Opts = {
  width: 40,
  height: 20,
} as const;

// tabler-icons: tag
export const PidLabelIcon = createIcon(
  <svg strokeWidth="1.5">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M7.5 7.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />
    <path d="M3 6v5.172a2 2 0 0 0 .586 1.414l7.71 7.71a2.41 2.41 0 0 0 3.408 0l5.592 -5.592a2.41 2.41 0 0 0 0 -3.408l-7.71 -7.71a2 2 0 0 0 -1.414 -.586h-5.172a3 3 0 0 0 -3 3z" />
  </svg>,
  tablerIconProps,
);

// tabler-icons: layout-grid
export const PaletteGridIcon = createIcon(
  <svg strokeWidth="1.5">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <rect x="4" y="4" width="6" height="6" rx="1" />
    <rect x="14" y="4" width="6" height="6" rx="1" />
    <rect x="4" y="14" width="6" height="6" rx="1" />
    <rect x="14" y="14" width="6" height="6" rx="1" />
  </svg>,
  tablerIconProps,
);

// tabler-icons: list
export const PaletteListIcon = createIcon(
  <svg strokeWidth="1.5">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <line x1="9" y1="6" x2="20" y2="6" />
    <line x1="9" y1="12" x2="20" y2="12" />
    <line x1="9" y1="18" x2="20" y2="18" />
    <line x1="5" y1="6" x2="5" y2="6.01" />
    <line x1="5" y1="12" x2="5" y2="12.01" />
    <line x1="5" y1="18" x2="5" y2="18.01" />
  </svg>,
  tablerIconProps,
);

export const StrokeStyleCenterIcon = createIcon(
  <g strokeWidth="2">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M3 12h6" />
    <path d="M11.5 12h1" />
    <path d="M15 12h6" />
  </g>,
  tablerIconProps,
);

export const StrokeStylePhantomIcon = createIcon(
  <g strokeWidth="2">
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M2 12h5" />
    <path d="M9.5 12h1" />
    <path d="M13 12h1" />
    <path d="M16.5 12h5" />
  </g>,
  tablerIconProps,
);

export const ArrowheadArchTickIcon = React.memo(
  ({ flip = false }: { flip?: boolean }) =>
    createIcon(
      <g
        transform={flip ? "translate(40, 0) scale(-1, 1)" : ""}
        stroke="currentColor"
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
      >
        <path d="M11,11 H31 M26,16 L36,6" />
      </g>,
      arrowheadPreviewIconProps,
    ),
);

// tabler-icons: settings
export const EngineeringSettingsIcon = createIcon(
  <g stroke="currentColor" fill="none" strokeWidth={1.75}>
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" />
    <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
  </g>,
  tablerIconProps,
);

export const EngineeringToolsIcon = createIcon(
  <g strokeWidth="1.5">
    {/* Hardhat brim */}
    <path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z" />
    {/* Center crown ridge */}
    <path d="M10 15V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v10" />
    {/* Left & right dome shells */}
    <path d="M4 15v-3a6 6 0 0 1 6-6" />
    <path d="M14 6a6 6 0 0 1 6 6v3" />
  </g>,
  tablerIconProps,
);

export const WirePipeIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="5" cy="17" r="2.2" />
    <circle cx="19" cy="7" r="2.2" />
    <path d="M7.2 17h4.8V7h4.8" />
  </g>,
  tablerIconProps,
);

export const LeaderIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M4 17l6 -9h10" />
    <path d="M4 17l4.5 -1.5l-2.5 -4z" />
  </g>,
  tablerIconProps,
);

export const BalloonIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="11" r="7" />
    <path d="M12 8v6" />
    <path d="M10.5 9.5l1.5 -1.5" />
    <path d="M12 18v3" />
  </g>,
  tablerIconProps,
);

export const DimensionLinearIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M4 6v12" />
    <path d="M20 6v12" />
    <path d="M4 12h16" />
    <path d="M6 10l-4 4" />
    <path d="M22 10l-4 4" />
  </g>,
  tablerIconProps,
);

export const DimensionAngularIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M4 19h16" />
    <path d="M4 19l11 -13" />
    <path d="M10 19a7 7 0 0 0 -2.2 -5.1" />
  </g>,
  tablerIconProps,
);

export const DimensionRadialIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="10" cy="14" r="6" />
    <path d="M10 14l9 -9" />
    <path d="M15 5h4v4" />
  </g>,
  tablerIconProps,
);

export const CalibrateScaleIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M3 14h18v4h-18z" />
    <path d="M7 14v-2" />
    <path d="M12 14v-3" />
    <path d="M17 14v-2" />
    <path d="M4 8h16" />
    <path d="M6 6l-2 2l2 2" />
    <path d="M18 6l2 2l-2 2" />
  </g>,
  tablerIconProps,
);

export const LatexMathIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M18 6h-10l5 6l-5 6h10" />
  </g>,
  tablerIconProps,
);

export const ElectricalSymbolIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M13 3l-6 10h6l-2 8l6 -10h-6z" />
  </g>,
  tablerIconProps,
);

export const ElectricalResistorIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h3l1.5 -4l3 8l3 -8l3 8l2 -4h2.5" />
  </g>,
  tablerIconProps,
);

export const ElectricalCapacitorIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h8" />
    <path d="M10 6v12" />
    <path d="M14 6v12" />
    <path d="M14 12h8" />
  </g>,
  tablerIconProps,
);

export const ElectricalInductorIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 14h3a2.2 2.2 0 0 1 4.5 0a2.2 2.2 0 0 1 4.5 0a2.2 2.2 0 0 1 4.5 0h3.5" />
  </g>,
  tablerIconProps,
);

export const ElectricalDiodeIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h6" />
    <path d="M8 7l7 5l-7 5z" />
    <path d="M15 7v10" />
    <path d="M15 12h7" />
  </g>,
  tablerIconProps,
);

export const ElectricalLedIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 14h6" />
    <path d="M8 10l6 4l-6 4z" />
    <path d="M14 10v8" />
    <path d="M14 14h7" />
    <path d="M13 7l3 -3m-2 0h2v2" />
    <path d="M17 9l3 -3m-2 0h2v2" />
  </g>,
  tablerIconProps,
);

export const ElectricalGroundIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M12 4v7" />
    <path d="M5 11h14" />
    <path d="M7.5 15h9" />
    <path d="M10 19h4" />
  </g>,
  tablerIconProps,
);

export const ElectricalBatteryIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h6" />
    <path d="M8 6v12" />
    <path d="M11 9v6" />
    <path d="M14 6v12" />
    <path d="M17 9v6" />
    <path d="M17 12h5" />
  </g>,
  tablerIconProps,
);

export const ElectricalAcSourceIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h3" />
    <circle cx="12" cy="12" r="7" />
    <path d="M8.5 12c1 -2.5 2.5 -2.5 3.5 0c1 2.5 2.5 2.5 3.5 0" />
    <path d="M19 12h3" />
  </g>,
  tablerIconProps,
);

export const ElectricalSwitchIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 14h5" />
    <circle cx="8" cy="14" r="1.2" />
    <path d="M9.2 13.4l6.5 -4.4" />
    <circle cx="17" cy="14" r="1.2" />
    <path d="M18.2 14h3.8" />
  </g>,
  tablerIconProps,
);

export const ElectricalPushbuttonNoIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 16h4.5" />
    <circle cx="7.7" cy="16" r="1.2" />
    <circle cx="16.3" cy="16" r="1.2" />
    <path d="M17.5 16h4.5" />
    <path d="M6.5 11h11" />
    <path d="M12 11v-5" />
    <path d="M9.5 6h5" />
  </g>,
  tablerIconProps,
);

export const ElectricalPushbuttonNcIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 14h4.5" />
    <circle cx="7.7" cy="14" r="1.2" />
    <circle cx="16.3" cy="14" r="1.2" />
    <path d="M17.5 14h4.5" />
    <path d="M6.5 16.2h11" />
    <path d="M12 16.2v-10.2" />
    <path d="M9.5 6h5" />
  </g>,
  tablerIconProps,
);

export const ElectricalOpAmpIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M3 9h4" />
    <path d="M3 15h4" />
    <path d="M7 5l11 7l-11 7z" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const ElectricalResistorIecIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <rect x="6" y="8" width="12" height="8" rx="0.5" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const ElectricalInductorIecIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <rect x="6" y="8.5" width="12" height="7" rx="0.5" fill="currentColor" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const ElectricalDiodeIecIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h20" />
    <path d="M8 7l7 5l-7 5z" />
    <path d="M15 7v10" />
  </g>,
  tablerIconProps,
);

export const ElectricalLedIecIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 14h19" />
    <path d="M8 10l6 4l-6 4z" />
    <path d="M14 10v8" />
    <path d="M13 7l3 -3m-2 0h2v2" />
    <path d="M17 9l3 -3m-2 0h2v2" />
  </g>,
  tablerIconProps,
);

export const ElectricalOpAmpIecIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 9h4" />
    <path d="M2 15h4" />
    <rect x="6" y="5" width="12" height="14" rx="1" />
    <path d="M18 12h4" />
    <path d="M9.5 9.5c.8 -1.2 2 -1.2 2.5 0c.5 1.2 1.7 1.2 2.5 0" />
  </g>,
  tablerIconProps,
);

export const ElectricalMosfetNIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h6" />
    <path d="M8 6v12" />
    <path d="M11 5.5v3" />
    <path d="M11 10.5v3" />
    <path d="M11 15.5v3" />
    <path d="M11 7h6v-5" />
    <path d="M11 17h6v5" />
    <path d="M11 12h6v5" />
    <path d="M14.5 10.5l-2.5 1.5l2.5 1.5z" fill="currentColor" stroke="none" />
  </g>,
  tablerIconProps,
);

export const ElectricalMosfetPIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h6" />
    <path d="M8 6v12" />
    <path d="M11 5.5v3" />
    <path d="M11 10.5v3" />
    <path d="M11 15.5v3" />
    <path d="M11 7h6v-5" />
    <path d="M11 17h6v5" />
    <path d="M11 12h6v-5" />
    <path d="M12.5 10.5l2.5 1.5l-2.5 1.5z" fill="currentColor" stroke="none" />
  </g>,
  tablerIconProps,
);

export const PidSymbolIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 15h4" />
    <path d="M6 10l6 5l-6 5z" />
    <path d="M18 10l-6 5l6 5z" />
    <path d="M18 15h4" />
    <path d="M12 15v-9" />
    <path d="M8 6h8" />
  </g>,
  tablerIconProps,
);

export const PidManualValveIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 15h4" />
    <path d="M6 10l6 5l-6 5z" />
    <path d="M18 10l-6 5l6 5z" />
    <path d="M18 15h4" />
    <path d="M12 15v-9" />
    <path d="M8 6h8" />
  </g>,
  tablerIconProps,
);

export const PidNeedleValveIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 15h4" />
    <path d="M6 10l6 5l-6 5z" />
    <path d="M18 10l-6 5l6 5z" />
    <path d="M18 15h4" />
    <path d="M9 4h6" />
    <path d="M12 4v10" />
    <path d="M9.8 11.5l2.2 2.8l2.2 -2.8" />
  </g>,
  tablerIconProps,
);

export const PidBallValveIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <path d="M6 7l6 5l-6 5z" />
    <path d="M18 7l-6 5l6 5z" />
    <path d="M18 12h4" />
    <circle cx="12" cy="12" r="2.8" />
  </g>,
  tablerIconProps,
);

export const PidSolenoidValveIcon = createIcon(
  <g strokeWidth="1.5">
    <rect x="8.5" y="2.5" width="7" height="6" />
    <path d="M13.1 4.1h-1.8a0.8 0.8 0 0 0 0 1.4h1.3a0.8 0.8 0 0 1 0 1.4h-1.8" />
    <path d="M12 8.5v6.5" />
    <path d="M2 15h4" />
    <path d="M6 11l6 4l-6 4z" />
    <path d="M18 11l-6 4l6 4z" />
    <path d="M18 15h4" />
  </g>,
  tablerIconProps,
);

export const PidCheckValveIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <path d="M6 6v12" />
    <path d="M18 6v12" />
    <path d="M6 8l12 8" />
    <path d="M15 16h3v-3" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const PidPressureRegulatorIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M6.5 9a5.5 5.5 0 0 1 11 0z" />
    <path d="M12 9v6" />
    <path d="M2 15h4" />
    <path d="M6 11l6 4l-6 4z" />
    <path d="M18 11l-6 4l6 4z" />
    <path d="M18 15h4" />
    <path d="M20 15v-8h-2.8" strokeDasharray="1.5 1.5" />
  </g>,
  tablerIconProps,
);

export const PidReliefValveIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M7.5 3h5" />
    <path d="M10 3v2l-2 1.2l4 2l-4 2l2 1.2v2.6" />
    <path d="M5.5 19.5l4.5 -5.5l4.5 5.5z" />
    <path d="M10 19.5v2.5" />
    <path d="M14.5 10l-4.5 4l4.5 4z" />
    <path d="M14.5 14h6.5" />
  </g>,
  tablerIconProps,
);

export const PidBurstDiscIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <rect x="6" y="6" width="12" height="12" />
    <path d="M6 6l6 6l-6 6" />
    <path d="M18 6l-6 6l6 6" />
    <path d="M12 6v12" strokeDasharray="2 2" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const PidFilterIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <rect x="6" y="6" width="12" height="12" />
    <path d="M12 6v12" strokeDasharray="2 2" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const PidPumpIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 13h3.5" />
    <circle cx="12" cy="13" r="6.5" />
    <path d="M12 6.5h9" />
    <path d="M9.5 8.5l6.5 4.5l-6.5 4.5z" />
  </g>,
  tablerIconProps,
);

export const PidTankIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M12 2v2" />
    <path d="M7 7a5 3 0 0 1 10 0v10a5 3 0 0 1 -10 0z" />
    <path d="M7 7h10" />
    <path d="M7 17h10" />
    <path d="M12 20v2" />
  </g>,
  tablerIconProps,
);

export const PidPressureSensorIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M8.2 12v-4h1.6a1.1 1.1 0 0 1 0 2.2h-1.6" />
    <path d="M13 8h3" />
    <path d="M14.5 8v4" />
  </g>,
  tablerIconProps,
);

export const PidTempSensorIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M7.8 8h3" />
    <path d="M9.3 8v4" />
    <path d="M13.2 8h3" />
    <path d="M14.7 8v4" />
  </g>,
  tablerIconProps,
);

export const PidFlowMeterIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M8 12v-4h2.5" />
    <path d="M8 10h2" />
    <path d="M13 8h3" />
    <path d="M14.5 8v4" />
  </g>,
  tablerIconProps,
);

export const PidThermocoupleIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M7.8 8h3" />
    <path d="M9.3 8v4" />
    <path d="M15.8 8.3a1.8 1.8 0 0 0 -2.8 1.7a1.8 1.8 0 0 0 2.8 1.7" />
  </g>,
  tablerIconProps,
);

export const PidLoadCellIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M8.4 8v4h2.2" />
    <path d="M15.8 8.3a1.8 1.8 0 0 0 -2.8 1.7a1.8 1.8 0 0 0 2.8 1.7" />
  </g>,
  tablerIconProps,
);

export const PidCapacitiveFillSensorIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M8.5 7v3.2h2.2" />
    <path d="M12.5 7h3" />
    <path d="M14 7v3.2" />
    <path d="M8.5 13h2.3" />
    <path d="M10.8 11.4v3.2" />
    <path d="M13.2 11.4v3.2" />
    <path d="M13.2 13h2.3" />
  </g>,
  tablerIconProps,
);

export const PidImuIcon = createIcon(
  <g strokeWidth="1.5">
    <rect x="5.5" y="3.5" width="13" height="13" />
    <circle cx="12" cy="10" r="6.5" />
    <path d="M12 16.5v5.5" />
    <path d="M7.7 8.2v3.6" />
    <path d="M9.7 11.8v-3.6l1.6 2.2l1.6 -2.2v3.6" />
    <path d="M14.5 8.2v2.5a1 1 0 0 0 2 0v-2.5" />
  </g>,
  tablerIconProps,
);

export const PidHeatExchangerIcon = createIcon(
  <g strokeWidth="1.5">
    <path d="M2 12h4" />
    <circle cx="12" cy="12" r="6" />
    <path d="M6 12h2l2 -3l4 6l2 -3h2" />
    <path d="M18 12h4" />
  </g>,
  tablerIconProps,
);

export const CgMarkerIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="12" r="7" />
    <path d="M12 5V12H19A7 7 0 0 0 12 5Z" fill="currentColor" stroke="none" />
    <path d="M12 19V12H5A7 7 0 0 0 12 19Z" fill="currentColor" stroke="none" />
    <path d="M2 12h20" />
    <path d="M12 2v20" />
  </g>,
  tablerIconProps,
);

export const CpMarkerIcon = createIcon(
  <g strokeWidth="1.5">
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    <path d="M2 12h3" />
    <path d="M19 12h3" />
    <path d="M12 2v3" />
    <path d="M12 19v3" />
  </g>,
  tablerIconProps,
);
