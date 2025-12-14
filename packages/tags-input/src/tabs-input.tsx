import * as React from "react";
import { Slot, Direction as DirectionPrimitive } from "radix-ui";
import {
  Primitive,
  RovingFocus,
  Context,
  useControllableState,
  composeEventHandlers,
  Collection as CollectionPrimitive,
  useComposedRefs,
} from "radix-ui/internal";

const escapeForRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Build a safe delimiter regex from an array of delimiter strings.
const buildDelimiterRegex = (delimiters: string[]) =>
  new RegExp(`[${delimiters.map((d) => escapeForRegex(d)).join("")}]`);

const getTagsFromValue = (value: string, delimiters: string[]) => {
  const regex = buildDelimiterRegex(delimiters);
  return value.split(regex);
};

type Orientation = Exclude<RovingFocus.RovingFocusGroupProps["orientation"], undefined>;
type Direction = Exclude<RovingFocus.RovingFocusGroupProps["dir"], "undefined">;
type FocusIntent = "first" | "last" | "prev" | "next";

const MAP_KEY_TO_FOCUS_INTENT: Record<string, FocusIntent> = {
  ArrowLeft: "prev",
  ArrowUp: "prev",
  ArrowRight: "next",
  ArrowDown: "next",
  PageUp: "first",
  Home: "first",
  PageDown: "last",
  End: "last",
};

function getDirectionAwareKey(key: string, dir?: Direction) {
  if (dir !== "rtl") return key;
  return key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key;
}

function getFocusIntent(event: React.KeyboardEvent, orientation?: Orientation, dir?: Direction) {
  const key = getDirectionAwareKey(event.key, dir);
  if (orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) return undefined;
  if (orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)) return undefined;
  return MAP_KEY_TO_FOCUS_INTENT[key];
}

interface TagsInputContextType {
  value: string[];
  maxItems?: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  orientation: Orientation;
  direction: Direction;
  inputValue: string;
  setInputValue: (value: string) => void;
  onItemCreate: (value: string) => void;
  onItemDelete: (index: number) => void;
  onItemEdit: (index: number) => void;
}

const [Collection, { useCollection, createCollectionScope, useInitCollection }] =
  CollectionPrimitive.unstable_createCollection<HTMLElement>("TagsInput");

const [createTagsInputContext] = Context.createContextScope("TagsInput", [
  createCollectionScope,
  RovingFocus.createRovingFocusGroupScope,
]);

const useRovingFocusGroupScope = RovingFocus.createRovingFocusGroupScope();

const [TagsInputContext, useTagsInputContext] =
  createTagsInputContext<TagsInputContextType>("TagsInput");

interface TagsInputOwnProps {
  orientation?: Orientation;
  dir?: Direction;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  maxItems?: number;
  delimiters?: string[];
}

type TagsInputRootProps = TagsInputOwnProps &
  Omit<React.ComponentProps<"div">, keyof TagsInputOwnProps>;

type ScopedProps<P> = P & { __scopeTagsInput?: Context.Scope };

const TagsInputRoot = React.forwardRef<HTMLDivElement, TagsInputRootProps>(
  (
    {
      __scopeTagsInput,
      value: valueProp,
      defaultValue = [],
      onValueChange,
      maxItems,
      dir,
      orientation = "horizontal",
      delimiters = [",", ";"],
      ...props
    }: ScopedProps<TagsInputRootProps>,
    forwardedRef
  ) => {
    const direction = DirectionPrimitive.useDirection(dir);
    const [inputValue, setInputValue] = React.useState("");
    const collectionState = useInitCollection();
    const [collection] = collectionState;
    const [value, setValue] = useControllableState({
      caller: "TagsInputRoot",
      prop: valueProp,
      defaultProp: defaultValue ?? [],
      onChange: React.useCallback((value: string[]) => onValueChange?.(value), [onValueChange]),
    });

    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const onInputValueChange = React.useCallback(
      (value: string) => {
        const items = getTagsFromValue(value, delimiters);
        const inputValue = items.pop();

        if (items.length > 0) {
          setValue((prev) => {
            const newTags = [...prev, ...items];
            return maxItems ? newTags.slice(0, maxItems) : newTags;
          });
        }

        setInputValue(inputValue ?? "");
        inputRef.current?.focus();
      },
      [setInputValue, setValue, delimiters, maxItems]
    );

    const onItemCreate = React.useCallback(
      (value: string) => {
        const items = getTagsFromValue(value, delimiters);

        if (items.length > 0) {
          setValue((prev) => {
            const newTags = [...prev, ...items];
            return maxItems ? newTags.slice(0, maxItems) : newTags;
          });
        }

        setInputValue("");
        inputRef.current?.focus();
      },
      [setInputValue, setValue, delimiters, maxItems]
    );

    const onItemDelete = React.useCallback(
      (index: number) => {
        setValue((prev) => {
          const newTags = [...prev];
          newTags.splice(index, 1);
          return newTags;
        });

        if (collection.at(index + 1)) {
          collection.at(index + 1)?.element.focus();
        } else {
          inputRef.current?.focus();
        }
      },
      [setValue, collection]
    );

    const onItemEdit = React.useCallback(
      (index: number) => {
        const itemValue = value[index];
        onItemDelete(index);
        setInputValue(itemValue);
        inputRef.current?.focus();
      },
      [value, onItemDelete]
    );

    return (
      <TagsInputContext
        scope={__scopeTagsInput}
        value={value}
        inputRef={inputRef}
        maxItems={maxItems}
        orientation={orientation}
        direction={direction}
        inputValue={inputValue}
        setInputValue={onInputValueChange}
        onItemCreate={onItemCreate}
        onItemDelete={onItemDelete}
        onItemEdit={onItemEdit}
      >
        <Collection.Provider scope={__scopeTagsInput} state={collectionState}>
          <Primitive.Root.div
            ref={forwardedRef}
            tabIndex={0}
            onFocus={(event) => {
              if (event.target === event.currentTarget) {
                inputRef.current?.focus();
              }
            }}
            {...props}
          />
        </Collection.Provider>
      </TagsInputContext>
    );
  }
);

TagsInputRoot.displayName = "TagsInputRoot";

interface TagsInputListProps extends React.ComponentProps<"div"> {
  renderItem?: (props: { value: string; onDelete: () => void }) => React.ReactNode;
}

const TagsInputList = React.forwardRef<HTMLDivElement, TagsInputListProps>(
  ({ __scopeTagsInput, renderItem, ...props }: ScopedProps<TagsInputListProps>, forwardedRef) => {
    const { value, orientation, direction } = useTagsInputContext(
      "TagsInputList",
      __scopeTagsInput
    );
    const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTagsInput);
    if (value.length === 0) return null;

    return (
      <Collection.Slot scope={__scopeTagsInput}>
        <RovingFocus.Root
          asChild
          {...rovingFocusGroupScope}
          orientation={orientation}
          dir={direction}
        >
          <Primitive.Root.div
            ref={forwardedRef}
            data-slot="input-tags-list"
            role="listbox"
            aria-label="Selected tags"
            className="flex flex-wrap items-center gap-1.5"
            aria-orientation={orientation}
            {...props}
          >
            {value.map((tag, index) => (
              <TagsInputListItemInternal
                key={`${tag}-${index}`}
                index={index}
                value={tag}
                render={renderItem}
              />
            ))}
          </Primitive.Root.div>
        </RovingFocus.Root>
      </Collection.Slot>
    );
  }
);

TagsInputList.displayName = "TagsInputList";

type TagsInputListItemProps = React.ComponentPropsWithoutRef<"div"> & {
  value: string;
  onDelete: () => void;
};

const TagsInputListItem = React.forwardRef<HTMLDivElement, TagsInputListItemProps>(
  ({ value, onDelete, ...props }, forwardedRef) => {
    return (
      <Primitive.Root.div ref={forwardedRef} {...props}>
        {value}
        <Primitive.Root.button
          type="button"
          onClick={() => {
            onDelete();
          }}
          aria-label={`Remove ${value}`}
        >
          x
        </Primitive.Root.button>
      </Primitive.Root.div>
    );
  }
);

TagsInputListItem.displayName = "TagsInputListItem";

interface TagsInputListItemInternalProps {
  index: number;
  value: string;
  render?: TagsInputListProps["renderItem"];
}

function TagsInputListItemInternal({
  __scopeTagsInput,
  value,
  index,
  render = TagsInputListItem,
}: ScopedProps<TagsInputListItemInternalProps>) {
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTagsInput);
  const { onItemDelete, onItemEdit, orientation, direction, inputRef } = useTagsInputContext(
    "TagsInputListItem",
    __scopeTagsInput
  );
  const collection = useCollection(__scopeTagsInput);

  return (
    <Collection.ItemSlot scope={__scopeTagsInput}>
      <RovingFocus.Item {...rovingFocusGroupScope} asChild focusable>
        <Slot.Slot
          role="option"
          onKeyDown={(event) => {
            if (["Delete", "Backspace", "Clear"].includes(event.key)) {
              event.preventDefault();
              event.stopPropagation();
              return onItemDelete(index);
            }

            if (event.key === "Enter") {
              if (event.target === event.currentTarget) {
                event.preventDefault();
                onItemEdit(index);
              }
            }

            if (
              getFocusIntent(event, orientation, direction) === "next" &&
              event.currentTarget === collection.last()?.[0]
            ) {
              event.preventDefault();
              inputRef.current?.focus();
            }
          }}
        >
          {render({
            value,
            onDelete: () => onItemDelete(index),
          })}
        </Slot.Slot>
      </RovingFocus.Item>
    </Collection.ItemSlot>
  );
}

type TagsInputInputProps = Omit<React.ComponentProps<"input">, "value">;

const TagsInputInput = React.forwardRef<HTMLInputElement, TagsInputInputProps>(
  (
    { __scopeTagsInput, onChange, onKeyDown, ...props }: ScopedProps<TagsInputInputProps>,
    forwardedRef
  ) => {
    const { inputRef, inputValue, orientation, direction, setInputValue, onItemCreate } =
      useTagsInputContext("TagsInputInput", __scopeTagsInput);
    const collection = useCollection(__scopeTagsInput);
    const composedRefs = useComposedRefs(forwardedRef, inputRef);

    return (
      <Primitive.Root.input
        ref={composedRefs}
        data-slot="input-tags-input"
        role="combobox"
        aria-controls="tags-listbox"
        aria-expanded="false"
        aria-autocomplete="list"
        value={inputValue}
        onChange={composeEventHandlers(onChange, (event) => setInputValue(event.target.value))}
        onKeyDown={composeEventHandlers(onKeyDown, (event) => {
          if (
            event.key === "Backspace" ||
            event.key === "Delete" ||
            getFocusIntent(event, orientation, direction) === "prev"
          ) {
            if (event.currentTarget.selectionStart === 0 && collection.size) {
              event.preventDefault();
              collection.at(collection.size - 1)?.element.focus();
            }
          }

          if (event.key === "Enter") {
            event.preventDefault();
            onItemCreate(event.currentTarget.value);
          }
        })}
        {...props}
      />
    );
  }
);

TagsInputInput.displayName = "TagsInputInput";

export {
  TagsInputRoot,
  TagsInputList,
  TagsInputListItem,
  TagsInputInput,
  //
  TagsInputRoot as Root,
  TagsInputList as List,
  TagsInputListItem as ListItem,
  TagsInputInput as Input,
};

export type { TagsInputRootProps, TagsInputListProps, TagsInputListItemProps, TagsInputInputProps };
