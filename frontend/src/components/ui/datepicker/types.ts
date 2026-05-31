export type DatePickerProps = {
  value: Date | null;
  onChange: (value: Date | null) => void;
  label?: string;
  disabled?: boolean;
  minDate?: Date;
  maxDate?: Date;
  className?: string;
  /** 对齐 MUI `slotProps.textField` 的占位符 */
  placeholder?: string;
};

export type DateRange = {
  start: Date | null;
  end: Date | null;
};

export type DateRangePickerProps = {
  value: DateRange;
  onChange: (value: DateRange) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
};
