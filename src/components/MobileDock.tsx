"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Ellipsis, House, ListTodo, Menu, Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { CreatePersonDrawer } from "@/features/people/components/CreatePersonDrawer";
import { PersonEntryDrawer } from "@/features/people/components/PersonEntryDrawer";
import { queueQuickCreate } from "@/features/shared/store/quick-create.store";
import { cn } from "@/lib/utils";

interface DockApp {
  name: string;
  icon: React.ReactNode;
  href: string;
  onClickFunction?: () => void | Promise<void>;
}

const PINNED_HREFS = ["/myinsta", "/pace", "/people", "/activity"];

function isHomePath(pathname: string) {
  return (
    pathname === "/" ||
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/")
  );
}

function isMissionsTasksPath(pathname: string) {
  return (
    pathname === "/missionsandtasks" ||
    pathname.startsWith("/missionsandtasks/")
  );
}

function splitMenu(apps: DockApp[]) {
  const byHref = new Map(apps.map((app) => [app.href, app]));
  const pinned = PINNED_HREFS.flatMap((href) => {
    const app = byHref.get(href);
    return app ? [app] : [];
  });
  const pinnedSet = new Set<string>(PINNED_HREFS);
  const rest = apps.filter((app) => !pinnedSet.has(app.href));
  return { pinned, rest };
}

interface MobileDockProps {
  apps: DockApp[];
  onApp: (app: DockApp) => void;
}

function MenuTile({
  name,
  icon,
  onClick,
  expanded,
}: {
  name?: string;
  icon: React.ReactNode;
  onClick: () => void;
  expanded?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="h-16 w-full min-w-0 flex-col gap-1 rounded-lg px-1"
      aria-label={name ?? "More"}
      aria-expanded={expanded}
      onClick={onClick}
    >
      <span className="flex size-5 items-center justify-center">{icon}</span>
      <span className="h-4 w-full truncate text-center text-[11px] leading-4 font-normal text-muted-foreground">
        {name ?? ""}
      </span>
    </Button>
  );
}

function DockTab({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-current={active ? "page" : undefined}
          onClick={onClick}
          className={cn(
            "relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[10px] leading-none",
            active ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {active ? (
            <motion.span
              layoutId="dock-pill"
              className="absolute inset-y-1 inset-x-1 rounded-full bg-muted"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          ) : null}
          <span className="relative flex size-5 items-center justify-center">
            {children}
          </span>
          <span className="relative">{label}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

export function MobileDock({ apps, onApp }: MobileDockProps) {
  const pathname = usePathname();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const onHome = isHomePath(pathname);
  const onTasks = isMissionsTasksPath(pathname);
  const { pinned, rest } = splitMenu(apps);

  useEffect(() => {
    document.body.classList.add("pb-24");
    return () => document.body.classList.remove("pb-24");
  }, []);

  const openCreate = (
    kind: "post" | "card" | "pace" | "task",
    href: string,
  ) => {
    setQuickOpen(false);
    queueQuickCreate(kind);
    router.push(href);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    setExpanded(false);
  };

  const openApp = (app: DockApp) => {
    closeMenu();
    void onApp(app);
  };

  return (
    <TooltipProvider>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        <div className="pointer-events-auto flex w-full max-w-md items-center gap-2">
          <div className="grid h-[3.75rem] flex-1 grid-cols-3 items-center rounded-full border border-border/70 bg-background/85 px-1.5 shadow-lg backdrop-blur-2xl">
            <DockTab
              active={onHome}
              label="Home"
              onClick={() => router.push("/dashboard")}
            >
              <House className="size-5" />
            </DockTab>
            <DockTab
              active={onTasks}
              label="Tasks"
              onClick={() => router.push("/missionsandtasks")}
            >
              <ListTodo className="size-5" />
            </DockTab>
            <DockTab
              active={false}
              label="Menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="size-5" />
            </DockTab>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                className="relative size-14 shrink-0 rounded-full shadow-lg"
                aria-label="Create"
                onClick={() => setQuickOpen(true)}
              >
                {reduceMotion ? null : (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-full bg-primary"
                    animate={{ scale: [1, 1.2, 1], opacity: [0.35, 0, 0.35] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: "easeOut" }}
                  />
                )}
                <Plus className="relative size-6" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Create</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <Drawer
        open={menuOpen}
        onOpenChange={(open) => {
          setMenuOpen(open);
          if (!open) setExpanded(false);
        }}
        direction="bottom"
      >
        <DrawerContent>
          <DrawerTitle className="sr-only">Apps</DrawerTitle>
          <nav className="grid grid-cols-3 gap-1 px-3 pt-2 pb-6">
            {pinned.map((app) => (
              <MenuTile
                key={app.href}
                name={app.name}
                icon={app.icon}
                onClick={() => openApp(app)}
              />
            ))}
            <MenuTile
              icon={<Ellipsis className="size-5" />}
              expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
            />
            {expanded
              ? rest.map((app, index) => (
                  <motion.div
                    key={app.href}
                    className="min-w-0"
                    initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: reduceMotion ? 0 : index * 0.03,
                      type: "spring",
                      stiffness: 420,
                      damping: 32,
                    }}
                  >
                    <MenuTile
                      name={app.name}
                      icon={app.icon}
                      onClick={() => openApp(app)}
                    />
                  </motion.div>
                ))
              : null}
          </nav>
        </DrawerContent>
      </Drawer>

      <Drawer open={quickOpen} onOpenChange={setQuickOpen} direction="bottom">
        <DrawerContent>
          <nav className="grid gap-1 px-4 pb-6 pt-4">
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => openCreate("task", "/missionsandtasks")}
            >
              Task
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => openCreate("post", "/myinsta")}
            >
              Post
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => openCreate("card", "/flashcards")}
            >
              Flashcard
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => openCreate("pace", "/pace")}
            >
              Pace
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => {
                setQuickOpen(false);
                setPersonOpen(true);
              }}
            >
              Person
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 justify-start"
              onClick={() => {
                setQuickOpen(false);
                setEntryOpen(true);
              }}
            >
              Like, hate, or moment
            </Button>
          </nav>
        </DrawerContent>
      </Drawer>

      <CreatePersonDrawer open={personOpen} onOpenChange={setPersonOpen} />
      <PersonEntryDrawer open={entryOpen} onOpenChange={setEntryOpen} />
    </TooltipProvider>
  );
}