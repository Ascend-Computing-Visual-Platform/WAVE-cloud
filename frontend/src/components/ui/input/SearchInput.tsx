import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";
import { Input } from "./Input";
import { InputAffix, InputSlot } from "./InputSlot";

export type SearchInputProps = Omit<ComponentProps<typeof Input>, "type"> & {
  containerClassName?: string;
  iconClassName?: string;
};

/** 带左侧搜索图标的药丸形输入框 */
export function SearchInput({
  className,
  containerClassName,
  iconClassName,
  size = "sm",
  ...props
}: SearchInputProps) {
  return (
    <InputSlot className={containerClassName}>
      <InputAffix side="start">
        <i
          className={cn("far fa-search text-xs text-muted-foreground", iconClassName)}
          aria-hidden
        />
      </InputAffix>
      <Input type="search" size={size} className={cn("pl-9", className)} {...props} />
    </InputSlot>
  );
}
