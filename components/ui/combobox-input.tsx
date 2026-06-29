"use client";

import * as React from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  emptyText?: string;
  className?: string;
}

export function ComboboxInput({
  value,
  onChange,
  options,
  placeholder = "選択または入力",
  emptyText = "見つかりません",
  className,
}: Props) {
  const [open, setOpen] = React.useState(false);
  const [inputValue, setInputValue] = React.useState("");

  const filtered = options.filter((o) =>
    o.toLowerCase().includes(inputValue.toLowerCase())
  );

  const isNew = inputValue.trim() && !options.includes(inputValue.trim());

  function select(v: string) {
    onChange(v);
    setInputValue("");
    setOpen(false);
  }

  function clear() {
    onChange("");
    setInputValue("");
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        role="combobox"
        aria-expanded={open}
        className={cn(
          "flex h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs ring-offset-background focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
      >
        <span className={value ? "text-foreground" : "text-muted-foreground"}>
          {value || placeholder}
        </span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="検索 または 新規入力..."
            value={inputValue}
            onValueChange={setInputValue}
          />
          <CommandList>
            {/* 新規追加 */}
            {isNew && (
              <>
                <CommandGroup heading="新規追加">
                  <CommandItem
                    value={inputValue.trim()}
                    onSelect={() => select(inputValue.trim())}
                    className="gap-2"
                  >
                    <Plus className="h-3.5 w-3.5 text-blue-600" />
                    <span className="text-blue-600 font-medium">「{inputValue.trim()}」を追加</span>
                  </CommandItem>
                </CommandGroup>
                {filtered.length > 0 && <CommandSeparator />}
              </>
            )}

            {/* 既存の選択肢 */}
            {filtered.length > 0 ? (
              <CommandGroup heading="既存の値">
                {filtered.map((option) => (
                  <CommandItem
                    key={option}
                    value={option}
                    onSelect={() => select(option)}
                    className="gap-2"
                  >
                    <Check
                      className={cn("h-4 w-4", value === option ? "opacity-100" : "opacity-0")}
                    />
                    {option}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : !isNew ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : null}

            {/* クリア */}
            {value && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={clear} className="text-slate-400 text-xs">
                    クリア
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
