import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@ui-sdk/react/field'
import { Textarea } from '@ui-sdk/react/textarea'

const count = new Intl.NumberFormat()

/**
 * The note being written, with how many characters are left. `error` says
 * what's wrong with the note itself, like a link in it: the field shows as
 * invalid and reads the error with the note. Problems sending, like the
 * daily limit, aren't the field's, so they belong outside it.
 */
export function NoteField({
  value,
  onValueChange,
  max,
  error,
}: {
  value: string
  onValueChange: (value: string) => void
  max: number
  error?: string
}) {
  return (
    <Field className="mt-3.5" invalid={error ? true : undefined}>
      <FieldLabel className="sr-only">Your note</FieldLabel>
      <Textarea
        className="field note-input"
        rows={4}
        maxLength={max}
        placeholder="You're doing better than you think."
        value={value}
        onValueChange={(next) => onValueChange(next)}
      />
      <div className="mt-2 flex items-start justify-between gap-3 text-[13px] leading-[18px]">
        {error && (
          <FieldError match className="m-0 font-bold text-cranberry">
            {error}
          </FieldError>
        )}
        <FieldDescription className="m-0 ml-auto text-muted tabular-nums">
          <span aria-hidden="true">
            {count.format(value.length)}/{count.format(max)}
          </span>
          <span className="sr-only">
            {count.format(value.length)} of {count.format(max)} characters
          </span>
        </FieldDescription>
      </div>
    </Field>
  )
}
