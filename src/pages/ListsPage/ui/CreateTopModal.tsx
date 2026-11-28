import { useNavigate } from "react-router-dom";
import { useAuthSession } from "@/features/auth";
import { loginPath } from "@/shared/lib/returnPath";
import { Modal } from "@/shared/ui";

type CreateTopModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const CHOICES = [
  {
    id: "template",
    title: "По готовому шаблону",
    text: "Выберите набор и расставьте по-своему",
    to: "/lists?tab=templates",
    needsLogin: false,
  },
  {
    id: "scratch",
    title: "Свой набор с нуля",
    text: "Соберите элементы — и сразу расставите",
    to: "/my-lists?create=template",
    needsLogin: true,
  },
] as const;

/** Первый шаг создания топа: взять готовый набор или собрать свой. */
export function CreateTopModal({ open, onOpenChange }: CreateTopModalProps) {
  const { profile } = useAuthSession();
  const navigate = useNavigate();

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Создать топ">
      <div className="lists-create">
        {CHOICES.map((choice) => (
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
