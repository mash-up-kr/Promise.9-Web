import {
  ReminderDiceButton,
  ReminderOnCard,
} from "@promise9/ui/reminder-card/ReminderCard";
import { ReminderCardTransition } from "@promise9/ui/reminder-card/ReminderCardTransition";
import { Text } from "@promise9/ui/text/Text";
import { Toggle } from "@promise9/ui/toggle/Toggle";
import { REMINDER_PRESETS } from "@shared/reminder/reminder.constants";
import { useState } from "react";
import { View } from "react-native";

import type { ReminderSectionProps } from "@/features/link/components/ReminderSection";
import {
  formatRemainingPeriod,
  formatReminderDate,
  formatReminderTime,
  getRandomReminderDays,
} from "@/features/link/reminder.utils";
import { addDaysDate, getTomorrowDate } from "@/utils/datetime";

import { TUTORIAL_REMINDER_TIME } from "../tutorial.constants";
import { advanceTutorial, markTutorialRolled } from "../tutorialStore";
import { tutorialTargetRef, useTutorialTargetAction } from "../tutorialTargets";

/**
 * 튜토리얼 2·3단계의 리마인드 섹션 — 토글·카드·주사위를 스포트라이트가 잴 수 있게 감싼다.
 * ReminderSection 은 공유 확장 번들에 들어가(OTA 밖) 고치지 않고, 같은 패키지 조각으로 다시 짠다.
 * 칩·날짜·시간 행은 스포트라이트가 막으므로 동작을 두지 않는다.
 */
export function TutorialReminderSection({
  value,
  onChange,
}: ReminderSectionProps) {
  const [isPresetTomorrow, setIsPresetTomorrow] = useState(false);

  const handleToggle = (isEnabled: boolean) => {
    if (!isEnabled) {
      setIsPresetTomorrow(false);
      onChange(null);
      return;
    }
    setIsPresetTomorrow(true);
    onChange({ date: getTomorrowDate(), ...TUTORIAL_REMINDER_TIME });
    advanceTutorial(2, 3);
  };

  const handleRandom = () => {
    if (!value) return;
    setIsPresetTomorrow(false);
    onChange({ ...value, date: addDaysDate(getRandomReminderDays()) });
    markTutorialRolled();
  };
  useTutorialTargetAction("reminderToggle", () => handleToggle(value === null));
  useTutorialTargetAction("dice", handleRandom);

  return (
    <View className="w-full gap-3">
      <View className="flex-row items-center justify-between">
        <Text variant="heading-2" className="text-text-normal">
          리마인드
        </Text>
        <View ref={tutorialTargetRef("reminderToggle")} collapsable={false}>
          <Toggle
            value={value !== null}
            onChange={handleToggle}
            accessibilityLabel="리마인드"
          />
        </View>
      </View>
      <ReminderCardTransition>
        {value && (
          <View ref={tutorialTargetRef("reminderCard")} collapsable={false}>
            <ReminderOnCard
              presets={REMINDER_PRESETS}
              selectedPresetDays={isPresetTomorrow ? 1 : null}
              onPreset={noop}
              diceButton={
                <View ref={tutorialTargetRef("dice")} collapsable={false}>
                  <ReminderDiceButton onPress={handleRandom} />
                </View>
              }
              dateLabel={formatReminderDate(value.date)}
              remainingLabel={formatRemainingPeriod(value.date)}
              timeLabel={formatReminderTime(value.hour, value.minute)}
              onOpenDate={noop}
              onOpenTime={noop}
            />
          </View>
        )}
      </ReminderCardTransition>
    </View>
  );
}

function noop() {}
