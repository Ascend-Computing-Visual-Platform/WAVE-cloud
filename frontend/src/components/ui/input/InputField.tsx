import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { m3 } from "@/lib/m3SurfaceClasses";
import { cn } from "@/lib/utils";
import { Input, type InputProps } from "./Input";

/** 表单字段标签（可用于非 Input 控件，如分段选择器） */
export function FieldLabel({
  children,
  htmlFor,
  className,
}: {
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  if (htmlFor) {
    return (
      <Label htmlFor={htmlFor} className={cn(m3.fieldLabel, "mb-1.5 block", className)}>
        {children}
      </Label>
    );
  }
  return <div className={cn(m3.fieldLabel, "mb-1.5", className)}>{children}</div>;
}

export type InputFieldProps = InputProps & {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  fieldClassName?: string;
  labelClassName?: string;
};

/** 标签 + 输入框 + 提示 / 错误信息 */
export function InputField({
  label,
  htmlFor,
  hint,
  error,
  id,
  className,
  fieldClassName,
  labelClassName,
  ...inputProps
}: InputFieldProps) {
  const inputId = id ?? htmlFor;

  return (
    <div className={cn("flex flex-col gap-2", fieldClassName)}>
      <FieldLabel htmlFor={inputId} className={labelClassName}>
        {label}
      </FieldLabel>
      <Input
        id={inputId}
        className={cn(error && "border-destructive", className)}
        aria-invalid={error ? true : undefined}
        {...inputProps}
      />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
