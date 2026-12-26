"use client";

import { useState } from "react";
import { ListPlus, Check } from "lucide-react";
import { usePartsListStore, type AddPartsListInput } from "@/stores/parts-list-store";
import { toast } from "@/components/ui/toast";

interface AddToPartsListButtonProps {
  item: AddPartsListInput;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function AddToPartsListButton({
  item,
  label = "Add to my parts list",
  compact = false,
  className = "",
}: AddToPartsListButtonProps) {
  const addItem = usePartsListStore((s) => s.addItem);
  const [added, setAdded] = useState(false);

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    addItem(item);
    setAdded(true);
    toast(`Added ${item.name} to your parts list`, { type: "success" });
    setTimeout(() => setAdded(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      data-testid="add-to-parts-list"
      className={
        className ||
        `inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary font-semibold text-primary-foreground transition hover:opacity-90 ${
          compact ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm"
        }`
      }
    >
      {added ? <Check className="h-4 w-4" /> : <ListPlus className="h-4 w-4" />}
      {added ? "Added to list" : label}
    </button>
  );
}
