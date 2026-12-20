          h('div', {
            style: { display: 'flex', height: 7, gap: 1, borderRadius: 9999, overflow: 'hidden', background: 'var(--secondary)', marginBottom: 8 },
            role: displayCw.usedPercent == null ? 'img' : 'meter',
            'aria-label': t('上下文用量'),
            'aria-valuenow': displayCw.usedPercent ?? undefined,
            'aria-valuemin': 0,
            'aria-valuemax': 100
          },
            nonFreeCategories.filter(({ c }) => segmentWidthPct(c) > 0).map(({ c, origIdx }) => {
              const segKey = c.key || c.label;
              return h('span', {
                key: segKey,
                className: 'agy-ctx-seg',
                'data-testid': `agy-ctx-seg-${segKey}`,
                'data-active': hoveredKey === segKey ? 'true' : undefined,
                'data-dimmed': hoveredKey && hoveredKey !== segKey ? 'true' : undefined,
                onMouseEnter: () => setHoveredKey(segKey),
                onMouseLeave: () => setHoveredKey(null),
                style: { width: `${Math.max(0.4, segmentWidthPct(c))}%`, background: colorFor(c, origIdx), height: '100%' }
              });
            })),
          h('div', { className: 'flex flex-col gap-0.5' },
            ...categories.map((c, i) => {
              const rowKey = c.key || c.label;
              const parentNorm = String(c.label || '').trim().toLowerCase();
              const rawKids = c.key === 'free' || !Array.isArray(c.children)
                ? []
                : c.children.filter(ch => ch && String(ch.label || '').trim() && Number.isFinite(Number(ch.tokens)) && Number(ch.tokens) > 0);
              const childItems = rawKids.length === 1 && String(rawKids[0].label || '').trim().toLowerCase() === parentNorm
                ? []
                : rawKids;
              const expandable = childItems.length > 0;
              const isExpanded = expandable && Boolean(expandedKeys?.[rowKey]);
              const rowContent = [
                h('span', {
                  key: 'swatch',
                  style: {
                    width: 10,
                    height: 10,
                    borderRadius: 2.5,
                    flexShrink: 0,
                    background: colorFor(c, i),
                    boxShadow: c.key === 'free' ? 'inset 0 0 0 1px var(--border)' : 'none'
                  }
                }),
                expandable
                  ? h('span', { key: 'label', className: 'flex-1 min-w-0 inline-flex items-center gap-1' },
                      h('span', { className: 'truncate text-secondary-foreground' }, contextCategoryName(c.label)),
                      h('span', { className: 'agy-ctx-chevron', 'aria-hidden': true }, ChevronIcon()))
                  : h('span', { key: 'label', className: 'flex-1 min-w-0 truncate text-secondary-foreground' }, contextCategoryName(c.label)),
                h('span', { key: 'tokens', className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(c.tokens)),
                h('span', { key: 'pct', className: 'text-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, c.percent == null ? '-' : `${Number(c.percent).toFixed(1)}%`)
              ];
              const rowProps = {
                title: c.tokens.toLocaleString('en-US')+' Token',
                key: expandable ? `${rowKey}-btn` : rowKey,
                className: `agy-ctx-row${expandable ? ' agy-ctx-row-expandable' : ''} flex items-center gap-2.5 text-compact tabular-nums`,
                'data-testid': `agy-ctx-row-${rowKey}`,
                'data-active': hoveredKey === rowKey ? 'true' : undefined,
                'data-dimmed': hoveredKey && hoveredKey !== rowKey ? 'true' : undefined,
                onMouseEnter: () => setHoveredKey(rowKey),
                onMouseLeave: () => setHoveredKey(null),
                ...(expandable ? {
                  type: 'button',
                  'aria-expanded': isExpanded,
                  onClick: () => setExpandedKeys(prev => ({ ...(prev || {}), [rowKey]: !prev?.[rowKey] }))
                } : {})
              };
              const rowEl = h(expandable ? 'button' : 'div', rowProps, ...rowContent);
              if (!expandable) return rowEl;
              return h(R.Fragment, { key: rowKey },
                rowEl,
                isExpanded && h('div', {
                  className: 'agy-ctx-children flex flex-col gap-0.5',
                  'data-testid': `agy-ctx-children-${rowKey}`
                }, rowKey==='其他开销'&&d.detail.complete&&h('small',{className:'pt-residual-note'},'按相邻请求净变化估算。首轮包含初始上下文；含图差额并非纯图片用量。推理为累计输出记录，不代表全部保留。'+(d.detail.adjusted?'负差已按比例抵扣。':'')), ...childItems.map((child, childIdx) => h('div', {
                  key: `${rowKey}-child-${childIdx}-${child.label}`,
                  title: child.label+' · '+child.tokens.toLocaleString('en-US')+' Token',
                  className: 'agy-ctx-child-row flex items-center gap-2.5 tabular-nums',
                  'data-testid': `agy-ctx-child-${rowKey}-${childIdx}`
                },
                  h('span', { className: 'flex-1 min-w-0 truncate text-muted-foreground', 'data-pt-tip': child.label }, contextChildName(child.label)),
                  h('span', { className: 'text-muted-foreground text-right whitespace-nowrap' }, tokens(child.tokens)),
                  h('span', { className: 'text-muted-foreground text-right whitespace-nowrap', style: { minWidth: '3.4em' } }, child.percent == null ? '-' : `${Number(child.percent).toFixed(1)}%`)))));
            })),
