import type { PropsWithChildren, ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { isIOS } from "@/constants/platform.constants";

import { Snackbar, type SnackbarAction } from "./Snackbar";

export interface SnackbarOptions {
  message: string;
  icon?: ReactNode;
  action?: SnackbarAction;
  // 자동 dismiss 까지 ms. 기본 4000.
  duration?: number;
  // 세션을 끝내며 띄운 안내 — 로그아웃 전환(hideOnSignOut)보다 먼저 떠도 닫지 않는다.
  keepOnSignOut?: boolean;
}

interface SnackbarContextValue {
  show: (options: SnackbarOptions) => void;
  hide: () => void;
  hideOnSignOut: () => void;
}

const DEFAULT_DURATION = 4000;
const ROOT_OUTLET_ID = "root";
const GAP_ABOVE_BOTTOM = 16;

const SnackbarContext = createContext<SnackbarContextValue | null>(null);

export function useSnackbar(): SnackbarContextValue {
  const ctx = useContext(SnackbarContext);
  if (!ctx) {
    throw new Error(
      "useSnackbar 는 <SnackbarProvider> 안에서만 쓸 수 있습니다.",
    );
  }
  return ctx;
}

interface ActiveSnackbar extends SnackbarOptions {
  // show 마다 증가 — 같은 내용을 다시 띄워도 새 스낵바로 본다(등장 애니메이션·자동 dismiss).
  id: number;
  /** 띄울 때 열려 있던 자리들(아래 → 위). */
  outletIds: string[];
}

interface SnackbarOutletContextValue {
  current: ActiveSnackbar | null;
  /** 등장 애니메이션을 마친 스낵바 — 다른 자리로 옮겨 그릴 때 다시 튀어나오지 않게. */
  enteredId: number | null;
  activeOutletId: string;
  /** 맨 위 화면(투명 모달 제외)의 하단 고정 요소 높이. 없으면 null. */
  bottomInset: number | null;
  onEntered: (id: number) => void;
  hide: () => void;
}

const SnackbarOutletContext = createContext<SnackbarOutletContextValue | null>(
  null,
);

function useSnackbarOutletContext(): SnackbarOutletContextValue {
  const ctx = useContext(SnackbarOutletContext);
  if (!ctx) {
    throw new Error(
      "SnackbarSlot 은 <SnackbarProvider> 안에서만 쓸 수 있습니다.",
    );
  }
  return ctx;
}

interface ScreenEntry {
  id: string;
  isModal: boolean;
  /** 닫히기 시작한 모달 — 화면에는 남아 있지만 스낵바 자리로는 세지 않는다. */
  isLeaving: boolean;
}

interface BottomInsetEntry {
  id: string;
  screenId: string | null;
  inset: number;
}

interface SnackbarLayoutContextValue {
  registerScreen: (screen: Omit<ScreenEntry, "isLeaving">) => void;
  unregisterScreen: (id: string) => void;
  setScreenLeaving: (id: string, isLeaving: boolean) => void;
  registerBottomInset: (entry: BottomInsetEntry) => void;
  unregisterBottomInset: (id: string) => void;
}

const SnackbarLayoutContext = createContext<SnackbarLayoutContextValue | null>(
  null,
);

interface SnackbarScreenContextValue {
  id: string;
  setLeaving: (isLeaving: boolean) => void;
}

const SnackbarScreenContext = createContext<SnackbarScreenContextValue | null>(
  null,
);

// 맨 위 화면과 그 위에 열린 투명 모달들. 투명 모달은 아래 화면을 가리지 않아 화면으로 세지 않는다.
function splitScreens(screens: ScreenEntry[]) {
  const baseIndex = screens.map((screen) => screen.isModal).lastIndexOf(false);
  return {
    baseScreenId: screens[baseIndex]?.id ?? null,
    modalIds: screens
      .slice(baseIndex + 1)
      .filter((screen) => !screen.isLeaving)
      .map((screen) => screen.id),
  };
}

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const idRef = useRef(0);
  const [current, setCurrent] = useState<ActiveSnackbar | null>(null);
  const [enteredId, setEnteredId] = useState<number | null>(null);
  // 떠 있는 화면들(아래 → 위). show 가 띄우는 순간의 목록을 읽도록 ref 에도 둔다.
  const [screens, setScreens] = useState<ScreenEntry[]>([]);
  const screensRef = useRef<ScreenEntry[]>([]);
  const [bottomInsets, setBottomInsets] = useState<BottomInsetEntry[]>([]);

  const hide = useCallback(() => setCurrent(null), []);
  const hideOnSignOut = useCallback(
    () => setCurrent((snackbar) => (snackbar?.keepOnSignOut ? snackbar : null)),
    [],
  );

  // 한 번에 하나만 — 새 show 는 이전 것을 대체한다.
  const show = useCallback((options: SnackbarOptions) => {
    idRef.current += 1;
    setCurrent({
      ...options,
      id: idRef.current,
      outletIds: splitScreens(screensRef.current).modalIds,
    });
    // iOS 에는 live region 이 없어 직접 읽어 준다(Android·웹은 RootSnackbarSlot 의 aria-live).
    if (isIOS) AccessibilityInfo.announceForAccessibility(options.message);
  }, []);

  // 그리는 자리와 따로 잰다 — 시트가 닫혀 아래 화면으로 옮겨 그려도 처음부터 다시 재지 않는다.
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(hide, current.duration ?? DEFAULT_DURATION);
    return () => clearTimeout(timer);
  }, [current, hide]);

  const layoutValue = useMemo(() => {
    const updateScreens = (next: ScreenEntry[]) => {
      screensRef.current = next;
      setScreens(next);
    };
    const unregisterScreen = (id: string) =>
      updateScreens(screensRef.current.filter((screen) => screen.id !== id));
    const unregisterBottomInset = (id: string) =>
      setBottomInsets((entries) => entries.filter((entry) => entry.id !== id));
    return {
      registerScreen: (screen: Omit<ScreenEntry, "isLeaving">) =>
        updateScreens([
          ...screensRef.current.filter(({ id }) => id !== screen.id),
          { ...screen, isLeaving: false },
        ]),
      unregisterScreen,
      setScreenLeaving: (id: string, isLeaving: boolean) => {
        const hasChange = screensRef.current.some(
          (screen) => screen.id === id && screen.isLeaving !== isLeaving,
        );
        if (!hasChange) return;
        updateScreens(
          screensRef.current.map((screen) =>
            screen.id === id ? { ...screen, isLeaving } : screen,
          ),
        );
      },
      registerBottomInset: (entry: BottomInsetEntry) =>
        setBottomInsets((entries) => [
          ...entries.filter(({ id }) => id !== entry.id),
          entry,
        ]),
      unregisterBottomInset,
    };
  }, []);

  const value = useMemo(
    () => ({ show, hide, hideOnSignOut }),
    [show, hide, hideOnSignOut],
  );
  const outletValue = useMemo(() => {
    const { baseScreenId, modalIds } = splitScreens(screens);
    const insets = bottomInsets
      .filter((entry) => entry.screenId === baseScreenId)
      .map((entry) => entry.inset);
    return {
      current,
      enteredId,
      activeOutletId: findActiveOutletId(current, modalIds),
      // 루트 자리는 Android·웹에서 시트 위에 그려진다 — 시트가 열려 있으면 그 한가운데를 가리지 않게 바닥에 둔다.
      bottomInset:
        modalIds.length === 0 && insets.length > 0 ? Math.max(...insets) : null,
      onEntered: setEnteredId,
      hide,
    };
  }, [current, enteredId, screens, bottomInsets, hide]);

  return (
    <SnackbarContext.Provider value={value}>
      <SnackbarLayoutContext.Provider value={layoutValue}>
        <SnackbarOutletContext.Provider value={outletValue}>
          {children}
          <RootSnackbarSlot />
        </SnackbarOutletContext.Provider>
      </SnackbarLayoutContext.Provider>
    </SnackbarContext.Provider>
  );
}

// 띄울 때 열려 있던 자리 중 아직 열린 맨 위 자리에 그린다. 나중에 열린 시트로 옮기면 원래 자리의 퇴장
// 애니메이션이 dim 아래로 비치고 시트에는 애니메이션 없이 새로 뜬다.
function findActiveOutletId(
  snackbar: ActiveSnackbar | null,
  openOutletIds: string[],
): string {
  const outletIds = (snackbar?.outletIds ?? []).filter((id) =>
    openOutletIds.includes(id),
  );
  return outletIds[outletIds.length - 1] ?? ROOT_OUTLET_ID;
}

interface SnackbarScreenProps extends PropsWithChildren {
  /** 투명 모달 라우트(시트·카드 모달)인지. */
  isModal: boolean;
}

/**
 * 루트 스택의 화면 하나. 스낵바 위치는 맨 위 화면(투명 모달 제외)의 하단 고정 요소를 따른다.
 * 투명 모달이 열려 있는 동안에는 바닥에 둔다. 그동안 띄운 스낵바는 그 모달의 것이다 — iOS 는 그 라우트를 네이티브 모달로 띄워
 * 루트에 그린 스낵바가 그 아래에 깔리므로 라우트 안 자리에 그리고, Android·웹은 루트 스낵바가 그대로 위에 보인다.
 */
export function SnackbarScreen({ isModal, children }: SnackbarScreenProps) {
  const id = useId();
  const layout = useContext(SnackbarLayoutContext);
  if (!layout) {
    throw new Error(
      "SnackbarScreen 은 <SnackbarProvider> 안에서만 쓸 수 있습니다.",
    );
  }
  const { registerScreen, unregisterScreen, setScreenLeaving } = layout;

  useLayoutEffect(() => {
    registerScreen({ id, isModal });
    return () => unregisterScreen(id);
  }, [registerScreen, unregisterScreen, id, isModal]);

  const value = useMemo(
    () => ({
      id,
      setLeaving: (isLeaving: boolean) => setScreenLeaving(id, isLeaving),
    }),
    [id, setScreenLeaving],
  );

  return (
    <SnackbarScreenContext.Provider value={value}>
      {children}
      {isModal && isIOS && <SnackbarSlot outletId={id} />}
    </SnackbarScreenContext.Provider>
  );
}

/**
 * 시트가 닫히기 시작할 때 부른다 — 그 뒤에 띄운 스낵바(저장 완료 등)는 아래 화면의 것이라,
 * 닫히는 시트 자리에 그렸다가 옮기면 위치가 튄다.
 */
export function useLeaveSnackbarScreen() {
  const setLeaving = useContext(SnackbarScreenContext)?.setLeaving;
  return useCallback(() => setLeaving?.(true), [setLeaving]);
}

/** 닫히던 시트가 다시 열리면 부른다 — 그 뒤의 스낵바는 다시 그 시트의 것이다. */
export function useRejoinSnackbarScreen() {
  const setLeaving = useContext(SnackbarScreenContext)?.setLeaving;
  return useCallback(() => setLeaving?.(false), [setLeaving]);
}

/** 화면 하단에 고정된 요소(탭 바 · CTA)가 보이는 동안 스낵바를 그 위로 올린다. inset 은 화면 바닥부터 요소 윗변까지. */
export function useSnackbarBottomInset(inset: number) {
  const id = useId();
  const layout = useContext(SnackbarLayoutContext);
  const screenId = useContext(SnackbarScreenContext)?.id ?? null;

  useLayoutEffect(() => {
    if (!layout) return;
    layout.registerBottomInset({ id, screenId, inset });
    return () => layout.unregisterBottomInset(id);
  }, [layout, id, screenId, inset]);
}

// 알림 영역은 문구보다 먼저 있어야 스크린 리더가 나중에 들어온 문구를 읽는다(웹 aria-live · Android live region).
function RootSnackbarSlot() {
  return (
    <View
      testID="snackbar-live-region"
      role="status"
      aria-live="polite"
      pointerEvents="box-none"
      className="absolute inset-0"
    >
      <SnackbarSlot outletId={ROOT_OUTLET_ID} />
    </View>
  );
}

function SnackbarSlot({ outletId }: { outletId: string }) {
  const { current, enteredId, activeOutletId, bottomInset, onEntered, hide } =
    useSnackbarOutletContext();
  const insets = useSafeAreaInsets();

  // Android·웹은 루트 자리가 시트 위에 그려져, 시트에 속한 스낵바도 루트가 그린다.
  const isDrawnHere =
    activeOutletId === outletId || (!isIOS && outletId === ROOT_OUTLET_ID);
  if (!current || !isDrawnHere) return null;
  return (
    <SnackbarHost
      key={current.id}
      options={current}
      bottom={(bottomInset ?? insets.bottom) + GAP_ABOVE_BOTTOM}
      shouldAnimateIn={current.id !== enteredId}
      onEntered={onEntered}
      onDismiss={hide}
    />
  );
}

function SnackbarHost({
  options,
  bottom,
  shouldAnimateIn,
  onEntered,
  onDismiss,
}: {
  options: ActiveSnackbar;
  bottom: number;
  shouldAnimateIn: boolean;
  onEntered: (id: number) => void;
  onDismiss: () => void;
}) {
  useEffect(() => onEntered(options.id), [onEntered, options.id]);

  return (
    <Animated.View
      // Figma: enter y 80→0·opacity 0→1 / exit y 0→40·opacity 1→0, spring(stiffness 420, damping 38).
      // exit 하강 거리는 FadeOutDown 기본값을 따름 — 정확히 40px 로 맞추려면 Keyframe 커스텀 필요, 육안 확인 후 조정.
      entering={
        shouldAnimateIn
          ? FadeInDown.springify()
              .damping(38)
              .stiffness(420)
              .withInitialValues({
                transform: [{ translateY: 80 }],
                opacity: 0,
              })
          : undefined
      }
      exiting={FadeOutDown.springify().damping(38).stiffness(420)}
      testID="snackbar-host"
      pointerEvents="box-none"
      className="absolute inset-x-0 items-center px-4"
      style={{ bottom }}
    >
      <View className="w-full max-w-[540px]">
        <Snackbar
          message={options.message}
          icon={options.icon}
          action={
            options.action
              ? {
                  label: options.action.label,
                  onPress: () => {
                    options.action?.onPress();
                    onDismiss();
                  },
                }
              : undefined
          }
        />
      </View>
    </Animated.View>
  );
}
