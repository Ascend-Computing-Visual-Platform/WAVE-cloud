/** M3 浮层动效：淡入 + 位移，无 zoom，300ms。与 `index.css` 中 `.motion-enter-*` 一致。 */
export const motionDuration = "duration-300";

export const motionOverlayBackdrop = [
  motionDuration,
  "data-[state=open]:animate-in data-[state=open]:fade-in-0",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
].join(" ");

/** Radix 锚定浮层（Popover / Dropdown / Select / Tooltip） */
export const motionOverlayContent = [
  motionDuration,
  "ease-out",
  "data-[side=bottom]:data-[state=open]:slide-in-from-top-10 data-[side=left]:data-[state=open]:slide-in-from-right-10",
  "data-[side=right]:data-[state=open]:slide-in-from-left-10 data-[side=top]:data-[state=open]:slide-in-from-bottom-10",
  "data-[side=bottom]:data-[state=closed]:slide-out-to-top-10 data-[side=left]:data-[state=closed]:slide-out-to-right-10",
  "data-[side=right]:data-[state=closed]:slide-out-to-left-10 data-[side=top]:data-[state=closed]:slide-out-to-bottom-10",
  "data-[state=open]:animate-in data-[state=open]:fade-in-0",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
  "data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0",
  "data-[state=delayed-open]:data-[side=bottom]:slide-in-from-top-10",
  "data-[state=delayed-open]:data-[side=left]:slide-in-from-right-10",
  "data-[state=delayed-open]:data-[side=right]:slide-in-from-left-10",
  "data-[state=delayed-open]:data-[side=top]:slide-in-from-bottom-10",
].join(" ");

/** 居中对话框 */
export const motionDialogContent = [
  "shadow-none",
  motionDuration,
  "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-10",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-bottom-10",
].join(" ");

/** Sheet 侧滑面板（小位移，适合配置面板/详情面板） */
export const motionSheetContent = [
  "shadow-none",
  motionDuration,
  "data-[state=open]:animate-in data-[state=open]:fade-in-0",
  "data-[side=bottom]:data-[state=open]:slide-in-from-bottom-10",
  "data-[side=left]:data-[state=open]:slide-in-from-left-10",
  "data-[side=right]:data-[state=open]:slide-in-from-right-10",
  "data-[side=top]:data-[state=open]:slide-in-from-top-10",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
  "data-[side=bottom]:data-[state=closed]:slide-out-to-bottom-10",
  "data-[side=left]:data-[state=closed]:slide-out-to-left-10",
  "data-[side=right]:data-[state=closed]:slide-out-to-right-10",
  "data-[side=top]:data-[state=closed]:slide-out-to-top-10",
].join(" ");

/** 侧边栏抽屉（全幅滑入/滑出，M3 缓动，适合导航抽屉/历史面板） */
export const motionDrawerSheet = [
  "shadow-none",
  motionDuration,
  "data-[state=open]:animate-in data-[state=open]:fade-in-0",
  "data-[side=left]:data-[state=open]:slide-in-from-left",
  "data-[side=right]:data-[state=open]:slide-in-from-right",
  "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
  "data-[side=left]:data-[state=closed]:slide-out-to-left",
  "data-[side=right]:data-[state=closed]:slide-out-to-right",
].join(" ");

/** 直接挂载的浮层（无 Radix open 状态） */
export const motionEnterFromBottom = "motion-enter-from-bottom";
export const motionEnterFromLeft = "motion-enter-from-left";
