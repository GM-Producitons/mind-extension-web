"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePickerInput } from "@/components/date-picker";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/features/shared/template/confirm-dialog";
import { PersonSkeleton } from "@/features/shared/template/page-skeletons";
import { PageHeader } from "@/features/shared/template/page-header";
import { cn } from "@/lib/utils";
import { usePersonPage } from "../hooks/use-person-page";

export function PersonDetail({ id }: { id: string }) {
  const { person, people, isLoading, error, linkPerson, unlinkPerson, setBirthday } =
    usePersonPage(id);
  const [query, setQuery] = useState("");
  const [unlinkId, setUnlinkId] = useState<string | null>(null);

  const others = people.filter((item) => item._id !== id);
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? others.filter((item) => item.name.toLowerCase().includes(needle))
    : others;
  const linkedPeople = person
    ? others.filter((item) => person.linkedIds.includes(item._id))
    : [];
  const unlinkTarget = others.find((item) => item._id === unlinkId) ?? null;

  return (
    <main className="flex min-h-full w-full flex-col pb-24 pt-3">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-3">
        <Button variant="ghost" size="icon" asChild className="w-fit">
          <Link href="/people" aria-label="Back">
            <ChevronLeft />
          </Link>
        </Button>

        {isLoading ? (
          <PersonSkeleton />
        ) : error || !person ? (
          <p className="text-xs text-destructive">{error ?? "Person not found"}</p>
        ) : (
          <>
            <PageHeader
              title={person.name}
              description={person.gender === "male" ? "Male" : "Female"}
              size="sm"
            />

            <div className="grid gap-1">
              <Label>Birthday</Label>
              <DatePickerInput
                key={person.birthday ?? "none"}
                value={person.birthday ?? ""}
                onChange={(event) => void setBirthday(event.target.value)}
              />
            </div>

            <section>
              <p className="mb-1 text-xs font-medium">Likes</p>
              {person.likes.length === 0 ? (
                <p className="text-xs text-muted-foreground">None</p>
              ) : (
                <ul className="text-sm">
                  {person.likes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <p className="mb-1 text-xs font-medium">Hates</p>
              {person.hates.length === 0 ? (
                <p className="text-xs text-muted-foreground">None</p>
              ) : (
                <ul className="text-sm">
                  {person.hates.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <p className="mb-1 text-xs font-medium">Moments</p>
              {person.moments.length === 0 ? (
                <p className="text-xs text-muted-foreground">None</p>
              ) : (
                <ul className="grid gap-2">
                  {person.moments.map((moment) => (
                    <li key={moment.createdAt + moment.text} className="text-sm">
                      <p>{moment.text}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {new Date(moment.createdAt).toLocaleDateString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="grid gap-2">
              <p className="text-xs font-medium">Linked</p>
              {linkedPeople.length > 0 ? (
                <TooltipProvider>
                  <ul className="flex gap-2 overflow-x-auto">
                    {linkedPeople.map((other) => (
                      <li
                        key={other._id}
                        className="relative shrink-0 rounded-md border border-border bg-card px-3 py-2 pr-8 text-sm"
                      >
                        {other.name}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="absolute top-1 right-1"
                              aria-label={`Unlink ${other.name}`}
                              onClick={() => setUnlinkId(other._id)}
                            >
                              <X />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Unlink</TooltipContent>
                        </Tooltip>
                      </li>
                    ))}
                  </ul>
                </TooltipProvider>
              ) : null}

              <InputGroup>
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search people"
                  aria-label="Search people"
                />
              </InputGroup>
            </section>
          </>
        )}
      </div>

      {person ? (
        <ul className="mt-2 w-full border-t border-border">
          {visible.length === 0 ? (
            <li className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
              {others.length === 0 ? "No one else yet" : "No matches"}
            </li>
          ) : (
            visible.map((other) => {
              const linked = person.linkedIds.includes(other._id);
              return (
                <li key={other._id} className="border-b border-border">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={linked}
                    className={cn(
                      "h-auto w-full justify-between rounded-none px-3 py-2 font-normal",
                      linked && "bg-muted/40 text-muted-foreground disabled:opacity-100",
                    )}
                    onClick={() => void linkPerson(other._id)}
                  >
                    <span>{other.name}</span>
                    {linked ? <Check /> : null}
                  </Button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}

      <ConfirmDialog
        open={unlinkTarget !== null}
        onOpenChange={(open) => {
          if (!open) setUnlinkId(null);
        }}
        title="Remove link"
        description={
          unlinkTarget ? `Unlink ${unlinkTarget.name} from ${person?.name ?? "this person"}.` : ""
        }
        confirmLabel="Remove"
        confirmVariant="destructive"
        onConfirm={async () => {
          if (!unlinkId) return;
          const removed = await unlinkPerson(unlinkId);
          if (removed) setUnlinkId(null);
        }}
      />
    </main>
  );
}