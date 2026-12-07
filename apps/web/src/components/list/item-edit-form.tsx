'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CreateItemRequestSchema, ErrorCode, type Item } from '@wishlist/contracts';
import { useEffect, useRef, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { formValuesOf, pastedLink } from '@/lib/add-input';
import { formErrorMap } from '@/lib/form-errors';
import { hasCode } from '@/lib/messages';
import { itemBody, liveTags } from '@/lib/tag-input';
import { TrashIcon } from './icons';
import { ItemFields, showFieldErrors } from './item-fields';
import { useListStatus } from './list-status';
import { useListTags, type TagBox } from './tag-field';
import { useTagSuggestions } from './use-tag-suggestions';
import { useListMutations } from './use-list-mutations';

/**
 * One item's form, opened in place (D37). Save sends all seven other fields, so a cleared field
 * becomes null (Plan 3b rule 7). It sends `tags` only when the tag field changed (Plan 7b ruling
 * 5): a tick or untick made elsewhere while the form was open then survives the save. Delete asks
 * first.
 */
export function ItemEditForm({
  item,
  onDone,
  onDelete,
  onDeleteClosed,
  onDirtyChange,
}: {
  item: Item;
  onDone: () => void;
  onDelete: () => void;
  onDeleteClosed: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { announce, fail } = useListStatus();
  const update = useMutation(useListMutations().update);
  const listTags = useListTags();
  const tagBox = useRef<TagBox>(null);
  const form = useForm({
    resolver: zodResolver(CreateItemRequestSchema, { error: formErrorMap }),
    defaultValues: formValuesOf(item),
  });
  const suggestions = useTagSuggestions(form, {});
  const { isDirty } = form.formState;
  const { setFocus } = form;

  // A pasted link loses its tracking (D118); it is never read here (D117), and typing is left alone.
  function onLinkInput(value: string, pasted: boolean) {
    const link = pasted ? pastedLink(value) : null;
    if (link && link.url !== value) form.setValue('url', link.url, { shouldDirty: true });
  }

  // Set when Delete is confirmed, so closing the dialog moves focus on instead of back to Delete.
  const deleting = useRef(false);

  useEffect(() => {
    onDirtyChange(isDirty);
    // A form that goes away (closed, or its item removed by a refetch) leaves nothing unsaved.
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    setFocus('title');
  }, [setFocus]);

  const save = form.handleSubmit(async (values) => {
    try {
      const tags = liveTags(values.tags ?? [], listTags);
      // Read from the form's control state now, not this render: adding the typed tag on submit
      // may have just dirtied the field.
      const body = itemBody({ ...values, tags }, form.getFieldState('tags').isDirty);
      const saved = await update.mutateAsync({ id: item.id, body });
      announce(`Saved “${saved.title}”.`);
      onDone();
    } catch (error) {
      if (showFieldErrors(form, error)) return;
      fail(error);
      // Gone on another device: the refetch removes the row, so close it now.
      if (hasCode(error, ErrorCode.NOT_FOUND)) onDone();
    }
  });

  // Text left in the tag box is added first, as Enter would add it; a name it refuses holds the
  // save back, with the reason on the field.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (tagBox.current?.addTyped() === false) {
      event.preventDefault();
      return;
    }
    void save(event);
  };

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label={`Edit ${item.title}`}
      className="flex flex-col gap-3.5 px-3.5 pt-1.5 pb-4"
    >
      <ItemFields
        form={form}
        idPrefix={`edit-${item.id}`}
        tagBox={tagBox}
        suggestions={suggestions}
        onLinkInput={onLinkInput}
      />
      <div className="flex flex-wrap items-center gap-2">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            {/* Not while a save is on its way: the DELETE would queue behind it, and “Saved” would be the last thing announced. */}
            <Button
              variant="link"
              size="compact"
              className="text-destructive"
              disabled={update.isPending}
            >
              <TrashIcon />
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              if (!deleting.current) return;
              event.preventDefault();
              onDeleteClosed();
            }}
          >
            <AlertDialogTitle>Delete “{item.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It comes off your list. This can’t be undone.
            </AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  deleting.current = true;
                  onDelete();
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <div className="flex-1" />
        <Button variant="secondary" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
