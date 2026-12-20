const navBar=h('div',{className:'pt-settings-nav','data-testid':'agy-settings-nav'},
        h('nav',{
          ref:categoryIndicator,
          className:'agy-pill pt-tabs pt-settings-tabs',
          role:'tablist',
          'aria-label':text('设置分类','Settings categories'),
          'data-testid':'agy-settings-categories'
        },...settingsCategories.map(([id,label],idx)=>h('button',{
          key:id,
          id:`${settingsId}-${id}`,
          type:'button',
          className:'agy-pill pt-tab',
          role:'tab',
          tabIndex:activeCat===id?0:-1,
          'aria-selected':activeCat===id,
          'aria-current':activeCat===id?'page':undefined,
          'aria-controls':`${settingsId}-panel`,
          'data-testid':`agy-settings-cat-${id}`,
          onClick:()=>activateCategory(id),
          onKeyDown:event=>navigateTabs(event,idx,settingsCategories,activateCategory)
        },label))),
        h('div',{className:'pt-search pt-settings-search'},
          icon('search',15,{'aria-hidden':true}),
          h('input',{
            ref:searchRef,
            type:'search',
            value:searchQuery,
            style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},
            placeholder:text('搜索设置…','Search settings…'),
            'aria-label':text('搜索设置…','Search settings…'),
            'data-testid':'agy-settings-search',
            onChange:e=>changeSearch(e?.target?.value??''),
            onKeyDown:e=>{if(e.key==='Escape'&&searchQuery&&!e.nativeEvent?.isComposing){e.preventDefault();e.stopPropagation?.();clearSearch();}}
          }),
          searchQuery&&h('button',{
            type:'button',
            className:'pt-settings-search-clear',
            'aria-label':text('清除搜索','Clear search'),
            'data-testid':'agy-settings-search-clear',
            onClick:clearSearch
          },icon('close',14,{'aria-hidden':true}))));
      
return h('div',{className:'pt-stack pt-settings'},
        env.settingsError()&&h('div',{role:'alert'},env.settingsError()),
        navBar,
        h('div',{
          ref:settingsPane,id:`${settingsId}-panel`,className:'pt-stack pt-settings-panel',
          role:trimmedQuery?undefined:'tabpanel','aria-labelledby':trimmedQuery?undefined:`${settingsId}-${activeCat}`
        },renderedSections.length?renderedSections:(aboutMatchesSearch?null:h('div',{className:'pt-card pt-empty-state','data-testid':'agy-settings-search-empty'},
          h('span',{className:'pt-empty-icon','aria-hidden':true},icon('search',18)),
          h('strong',{role:'status'},text('未找到匹配的设置项','No matching settings')),
          h(Uy,{variant:'secondary',size:'sm',type:'button',
            'data-testid':'agy-settings-search-empty-clear',onClick:clearSearch
          },text('清除搜索','Clear search')))),
        null));