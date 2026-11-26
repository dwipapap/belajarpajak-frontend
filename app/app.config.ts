export default defineAppConfig({
  ui: {
    colors: {
      primary: 'indigo',
      neutral: 'slate'
    },
    select: {
      slots: {
        content: 'min-w-(--reka-select-trigger-width) w-max max-w-[min(40rem,calc(100vw-2rem))] max-h-[min(22rem,var(--reka-select-content-available-height,22rem))]',
        item: 'items-start py-2',
        itemLabel: 'whitespace-normal break-words leading-snug'
      }
    },
    selectMenu: {
      slots: {
        content: 'min-w-(--reka-combobox-trigger-width) w-max max-w-[min(40rem,calc(100vw-2rem))] max-h-[min(22rem,var(--reka-combobox-content-available-height,22rem))]',
        item: 'items-start py-2',
        itemLabel: 'whitespace-normal break-words leading-snug'
      }
    }
  }
})
