import { useNavigate } from "react-router-dom";
import { useAuthSession } from "@/features/auth";
import { loginPath } from "@/shared/lib/returnPath";
import { Modal } from "@/shared/ui";
import { tr } from "@/shared/i18n";

type CreateTopModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function choices() {
  return [
    {
      id: "template",
      title: tr("По готовому шаблону", "From a ready-made template"),
      text: tr(
        "Выберите набор и расставьте по-своему",
        "Pick a set and arrange it your way",
      ),
      to: "/lists?tab=templates",
      needsLogin: false,
    },
    {
      id: "scratch",
      title: tr("Свой набор с нуля", "Your own set from scratch"),
      text: tr(
        "Соберите элементы — и сразу расставите",
        "Collect items and arrange them right away",
      ),
      to: "/my-lists?create=template",
      needsLogin: true,
    },
  ] as const;
}

/** Первый шаг создания топа: взять готовый набор или собрать свой. */
export function CreateTopModal({ open, onOpenChange }: CreateTopModalProps) {
  const { profile } = useAuthSession();
  const navigate = useNavigate();

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Создать топ", "Create a top")}
    >
      <div className="lists-create">
        {choices().map((choice) => (
          <button
            key={choice.id}
            type="button"
            className="lists-create__choice"
            onClick={() => {
              onOpenChange(false);
              navigate(choice.needsLogin && !profile ? loginPath(choice.to) : choice.to);
            }}
          >
            <span className="lists-create__title">{choice.title}</span>
            <span className="lists-create__text">{choice.text}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
