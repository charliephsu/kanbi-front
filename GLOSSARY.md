# Kanbi

A kanban app where a user keeps Tasks on a Board and moves them between Columns as work progresses.

## Language

**Board**:
The single kanban surface a user works on, made up of an ordered set of **Columns**.
_Avoid_: Project, workspace

**Column**:
One named stage of work on the **Board**, holding an ordered stack of **Tasks**. Columns can be renamed but not added, removed or reordered.
_Avoid_: List, lane, stage, status

**Task**:
One unit of work, with a title and an optional description, that sits in exactly one **Column** at a **Position**.
_Avoid_: Card, ticket, item, issue

**Position**:
A **Task**'s place within its **Column**, counted from the top starting at zero.
_Avoid_: Order, rank, index

**Move**:
Putting a **Task** into a **Column** (the same one or another) at a chosen **Position**.
_Avoid_: Drag, transfer

**Task List**:
A searchable, filterable, sortable and paged view of all **Tasks** across every **Column**, independent of the **Board** layout.
_Avoid_: List (on its own), table, search results

**Timezone**:
The user's chosen time zone, in which every date and time in the app is shown and interpreted.
_Avoid_: Locale, region
