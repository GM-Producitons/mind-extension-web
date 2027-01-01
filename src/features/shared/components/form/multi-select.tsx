"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface MultiSelectOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  minSelected?: number;
  className?: string;
}

export const MultiSelect = React.forwardRef<HTMLButtonElement, MultiSelectProps>(
  (
    {
      options,
      value,
      onChange,
      placeholder = "Select...",
      disabled,
      minSelected = 0,
      className,
    },
    ref,
  ) => {
    const selected = new Set(value);

    const toggle = (optionValue: string) => {
      if (selected.has(optionValue)) {
        if (value.length <= minSelected) return;
        onChange(value.filter((item) => item !== optionValue));
        return;
      }
      onChange([...value, optionValue]);
    };

    const summary =
      value.length === 0
        ? placeholder
        : value.length <= 2
          ? value
              .map((item) => options.find((option) => option.value === item)?.label ?? item)
              .join(", ")
          : `${value.length} selected`;

    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            ref={ref}
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            className={cn("h-7 max-w-40 justify-between gap-1 px-2 text-xs", className)}
          >
            <span className="truncate">{summary}</span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-48 p-1" align="end">
          <ul className="max-h-56 overflow-y-auto">
            {options.map((option) => {
              const checked = selected.has(option.value);
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    disabled={option.disabled}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50"
                    onClick={() => toggle(option.value)}
                  >
                    <span
                      className={cn(
                        "flex size-4 items-center justify-center rounded-[4px] border border-input",
                        checked && "border-primary bg-primary text-primary-foreground",
                      )}
                    >
                      {checked ? <Check className="size-3" /> : null}
                    </span>
                    {option.icon}
                    <span className="min-w-0 truncate">{option.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
    );
  },
);

MultiSelect.displayName = "MultiSelect";
