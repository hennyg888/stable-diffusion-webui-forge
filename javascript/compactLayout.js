/**
 * Alternative arrangement used when the "Compact prompt layout" setting is on.
 *
 * Python has already moved the generate box, the save/send buttons and the infotext into the
 * left column (see Toprow.sidebar_layout and create_output_panel's sidebar_container), so the
 * right-hand column holds nothing but the gallery. What is left is geometry:
 *
 *   - the two tab bars are clamped to the width of the left column, and
 *   - the results column is raised alongside them so the gallery can fill the whole window.
 *
 * Neither can be expressed in CSS alone - the tab bars are not descendants of the left column
 * and know nothing about its (user-resizable) width - so the numbers are measured here and
 * published as custom properties that the `body.compact-scheme` rules in style.css consume:
 *
 *   --compact-left-w     width of the left column, to clamp the tab bars to
 *   --compact-pull-up    how far to raise the results column to clear both tab bars
 *   --compact-pane-top   where it lands on screen, to size it against the viewport
 *
 * The layout is only applied while a generation tab is actually showing its image; on Lora,
 * Settings, Extensions and friends everything reverts to the stock full-width layout.
 */
var compactLayout = (function() {
    const TABS = ['txt2img', 'img2img'];

    let scheduled = null;
    const published = {};

    /** Writes a custom property only when it actually changed, to avoid needless style invalidation. */
    function publish(name, value) {
        if (published[name] === value) return;
        published[name] = value;
        document.body.style.setProperty(name, value);
    }

    function activeTabname() {
        const content = get_uiCurrentTabContent();
        if (!content) return null;

        const tabname = content.id.replace(/^tab_/, '');
        if (TABS.indexOf(tabname) === -1) return null;

        // The extra networks tabs (Generation / Lora / ...) live above the columns, so the layout
        // only makes sense while the Generation tab - the one holding the gallery - is showing.
        // That tab has no DOM id to test: gr.Tab's `id=` is gradio's own tab identifier, not an
        // elem_id. Test the gallery column instead, which does carry a real elem_id.
        const results = gradioApp().getElementById(tabname + '_results');
        return results && results.offsetParent !== null ? tabname : null;
    }

    /** Vertical position of `el` in document space. Layout only, so unaffected by scrolling. */
    function documentTop(el) {
        let top = 0;
        while (el) {
            top += el.offsetTop;
            el = el.offsetParent;
        }
        return top;
    }

    function apply() {
        scheduled = null;

        const tabname = activeTabname();
        document.body.classList.toggle('compact-scheme-active', tabname !== null);
        if (tabname === null) return;

        const results = gradioApp().getElementById(tabname + '_results');
        const row = results && results.closest('.resize-handle-row');
        const nav = gradioApp().querySelector('#tabs > .tab-nav');
        if (!results || !row || !nav) return;

        const leftCol = row.firstElementChild;
        if (leftCol) {
            setLeftWidth(leftCol.offsetWidth);
        }

        // raise the column as far as the topmost band that has been clamped to the left
        // column - quicksettings when it is present, otherwise the top-level tab bar
        const anchor = gradioApp().querySelector('#quicksettings') || nav;

        // the results column and the left column are grid siblings, so they share a natural top;
        // reading it off the left column avoids having to undo the sticky offset on the results
        const anchorTop = documentTop(anchor);
        const naturalTop = leftCol ? documentTop(leftCol) : documentTop(results);

        const pullUp = Math.max(0, naturalTop - anchorTop);
        publish('--compact-pull-up', pullUp + 'px');
        publish('--compact-pane-top', anchorTop + 'px');
    }

    function setLeftWidth(width) {
        publish('--compact-left-w', width + 'px');
    }

    function schedule() {
        if (!document.body.classList.contains('compact-scheme')) return;
        if (scheduled !== null) return;

        scheduled = requestAnimationFrame(apply);
    }

    return {
        schedule: schedule,

        /** Called from resizeHandle.js on every frame of a column drag, so the tab bars keep up. */
        onColumnResize: function(row, width) {
            if (!document.body.classList.contains('compact-scheme')) return;
            if (row.closest('.tabitem') && row.offsetParent !== null) {
                setLeftWidth(width);
            }
        },
    };
})();


onUiLoaded(function() {
    // Python only emits the output sidebar when the compact layout is active, so its presence
    // is the signal that the whole scheme is on - same trick extraNetworks.js uses
    if (!gradioApp().querySelector('#txt2img_output_sidebar')) return;

    document.body.classList.add('compact-scheme');

    // tab bars change what is visible without mutating the tree the main observer watches
    gradioApp().addEventListener('click', function(e) {
        if (e.target.closest('.tab-nav button')) {
            compactLayout.schedule();
        }
    });

    window.addEventListener('resize', compactLayout.schedule);
    onUiTabChange(compactLayout.schedule);
    onAfterUiUpdate(compactLayout.schedule);

    compactLayout.schedule();
});
