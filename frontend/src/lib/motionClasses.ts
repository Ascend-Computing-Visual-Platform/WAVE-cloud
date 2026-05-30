/** M3 浮层动效：淡入 + 位移，无 zoom，300ms。与 `index.css` 中 `.motion-enter-*` 一致。 */
export const motionDuration = "duration-300";

export const motionOverlayBackdrop = [
  motionDuration,
  "data-open:animate-in data-open:fade-in-0",
  "data-closed:animate-out data-closed:fade-out-0",
].join(" ");

/** Radix 锚定浮层（Popover / Dropdown / Select / Tooltip） */
export const motionOverlayContent = [
  "shadow-none",
  motionDuration,
  "data-[side=bottom]:slide-in-from-top-10 data-[side=left]:slide-in-from-right-10",
  "data-[side=right]:slide-in-from-left-10 data-[side=top]:slide-in-from-bottom-10",
  "data-[side=bottom]:data-closed:slide-out-to-top-10 data-[side=left]:data-closed:slide-out-to-right-10",
  "data-[side=right]:data-closed:slide-out-to-left-10 data-[side=top]:data-closed:slide-out-to-bottom-10",
  "data-open:animate-in data-open:fade-in-0",
  "data-closed:animate-out data-closed:fade-out-0",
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
  "data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-10",
  "data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-bottom-10",
].join(" ");

/** Sheet 侧滑面板（按边方向） */
export const motionSheetContent = [
  "shadow-none",
  motionDuration,
  "data-open:animate-in data-open:fade-in-0",
  "data-[side=bottom]:data-open:slide-in-from-bottom-10",
  "data-[side=left]:data-open:slide-in-from-left-10",
  "data-[side=right]:data-open:slide-in-from-right-10",
  "data-[side=top]:data-open:slide-in-from-top-10",
  "data-closed:animate-out data-closed:fade-out-0",
  "data-[side=bottom]:data-closed:slide-out-to-bottom-10",
  "data-[side=left]:data-closed:slide-out-to-left-10",
  "data-[side=right]:data-closed:slide-out-to-right-10",
  "data-[side=top]:data-closed:slide-out-to-top-10",
].join(" ");

/** 直接挂载的浮层（无 Radix open 状态） */
export const motionEnterFromBottom = "motion-enter-from-bottom";
export const motionEnterFromLeft = "motion-enter-from-left";
