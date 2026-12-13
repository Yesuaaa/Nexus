import { FormInput, FormTextarea } from "@/components/ui/form-input"

export function DeliverableFields({
  title,
  description,
  onTitleChange,
  onDescriptionChange,
  titleLabel = "Title",
  descriptionPlaceholder,
  disabled,
  required,
}: {
  title: string
  description: string
  onTitleChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  titleLabel?: string
  descriptionPlaceholder?: string
  disabled?: boolean
  required?: boolean
}) {
  return (
    <>
      <label className="grid gap-2 text-xs font-medium">
        {titleLabel}
        <FormInput
          value={title}
          maxLength={300}
          disabled={disabled}
          required={required}
          onChange={(event) => onTitleChange(event.currentTarget.value)}
        />
      </label>
      <label className="grid gap-2 text-xs font-medium">
        Description
        <FormTextarea
          value={description}
          maxLength={4000}
          rows={4}
          disabled={disabled}
          placeholder={descriptionPlaceholder}
          onChange={(event) => onDescriptionChange(event.currentTarget.value)}
        />
      </label>
    </>
  )
}
