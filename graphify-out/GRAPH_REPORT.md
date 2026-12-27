# Graph Report - kadem-web  (2026-11-07)

## Corpus Check
- 314 files · ~376,899 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3338 nodes · 6445 edges · 197 communities (182 shown, 15 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 57 edges (avg confidence: 0.77)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `93ad5697`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- HealthTrackingTab.vue
- KademTabs.vue
- KademNexo.vue
- RadioFlow.vue
- CategoryCombo.vue
- HealthWindow.vue
- NewProject.vue
- decode_html_entities
- PlayerWrapper.vue
- NexoInvestmentsTab.vue
- homeView.vue
- syncService.js
- AccountCenter.vue
- TrackList.vue
- PlaylistHeader.vue
- BaseModal.vue
- TaskDetailForm.vue
- headerSystem.vue
- reloadAll
- main.js
- ConfirmationModal.vue
- dependencies
- devDependencies
- HealthCheckinModal.vue
- TaskRelations.vue
- ProjectKanban.vue
- authView.vue
- TrackOptionsMenu.vue
- genos_command.js
- PlaylistSidebar.vue
- app.js
- AgendaWindow.vue
- normalize
- VideoModal.vue
- useAppStore
- MainInformations.vue
- NexoGenosPairing.vue
- MfaChallenge.vue
- NexoReceiptsTab.vue
- MacroCategoryCombo.vue
- refreshTransactionDrivenViews
- auth.js
- SearchableDropdown.vue
- OtpInput.vue
- ReauthModal.vue
- mobileNavigation.js
- AudioSettingsPanel.vue
- findCategory
- BaseWindow.vue
- QueueSidebar.vue
- KanbanPresetPicker.vue
- healthGroups.test.js
- RadioInsightsPanel.vue
- kanbanBoard.test.js
- moneyInput
- financeRepository.js
- NexoCsvPreviewModal.vue
- scripts
- genos_bridge.js
- run
- switchComponent.vue
- CustomDropdown.vue
- radioNormalizationIntegration.test.js
- App.vue
- HealthTrackerGroupModal.vue
- clear_pasted_attachment
- DevicesSection.vue
- reload
- package.json
- PipManager.vue
- player.js
- MediaSessionManager
- exclude
- resetPasswordView.vue
- .prettierrc.json
- biometricAuth.js
- healthObjectTypes.js
- README.md
- snapshot_task
- HealthObjectModal.vue
- logoutView.vue
- Como configurar o Background do Modo Escuro no Kadem
- NexoPhysicalWealthTab.vue
- SideModal.vue
- NexoMonthPicker.vue
- AGENTS.md
- HealthTrackingInsights.vue
- HealthCategoryModal.vue
- clampToMacroTone
- HealthPublicCardTab.vue
- GenosRemoteHost.vue
- UploadTrackModal.vue
- getPlanLimits
- LyricsModal.vue
- alexaAuthView.vue
- ProjectDropdown.vue
- apiErrorMessage
- global.js
- captureSyncSession
- NexoTransactionsTable.vue
- modalHistory.js
- NotificationTray.vue
- receipts.test.js
- select_playlist
- Configuration.vue
- useAuthStore
- TrackReaction.vue
- HealthObjectsTab.vue
- db.js
- ProductivityWindow.vue
- ProjectWorkspaceTab.vue
- agendaCalendar.js
- ProjectsWindow.vue
- finish_task_drag_preview
- RadioListeningTracker
- financeService.js
- financeNotificationDisplay.js
- download_attachment
- genosBridge.test.js
- NexoCreditTab.vue
- upload_attachment_file
- genosPairing.test.js
- RecoveryEmailModal.vue
- healthInsights.js
- animate_filter_change
- findMacroByName
- biometricDeclinedKey
- HealthTrackingOverview.vue
- selectFiles
- ProjectStatusDropdown.vue
- TotpSetupModal.vue
- AgendaEventModal.vue
- db
- openConfirmation
- close_options
- close_playlist_filter
- ImageCropperModal.vue
- windows.js
- deleteInvestmentGoal
- receiptItemGrouping.js
- HealthActionModal.vue
- NexoTransactionModal.vue
- genosAccess.js
- cancel_create_task
- usePlayerStore
- @fortawesome/free-solid-svg-icons
- markdown-it
- calculate_dropdown_position
- vue-router
- close_assignee_menu
- agendaLinks.js
- dateWidget.vue
- GlobalPlayerHost.vue
- genosBridge/health.js
- MfaSection.vue
- financeCredit.js
- genosBridge/agenda.js
- agenda.test.js
- event
- buildCsvExactKey
- PrivacySettings.vue
- authSession.js
- HealthRelationModal.vue
- NexoFilterPanel.vue
- fetchProducts
- HealthTrackerModal.vue
- parse_bridge_command
- start_ticker
- stores/health.js
- set_volume

## God Nodes (most connected - your core abstractions)
1. `useAuthStore` - 73 edges
2. `usePlayerStore` - 39 edges
3. `useAppStore` - 38 edges
4. `captureSyncSession()` - 33 edges
5. `db` - 31 edges
6. `api` - 30 edges
7. `apiErrorMessage()` - 27 edges
8. `useUtilsStore` - 26 edges
9. `useVaultStore` - 26 edges
10. `assertSyncSession()` - 25 edges

## Surprising Connections (you probably didn't know these)
- `useProjectStore` --indirect_call--> `local_id()`  [INFERRED]
  src/stores/projects.js → tests/uiPerformance.test.js
- `makeStore()` --indirect_call--> `selectivePersistence()`  [INFERRED]
  tests/uiPerformance.test.js → src/plugins/selectivePersistence.js
- `mounted()` --indirect_call--> `event()`  [INFERRED]
  src/components/projects/ProjectStatusDropdown.vue → src/components/agenda/AgendaEventModal.vue
- `harness()` --indirect_call--> `value()`  [INFERRED]
  tests/biometricAuth.test.js → src/components/finance/nexo/NexoMonthPicker.vue
- `debounce()` --indirect_call--> `context()`  [INFERRED]
  src/stores/player.js → tests/genosPairing.test.js

## Import Cycles
- 3-file cycle: `src/router/index.js -> src/views/authView.vue -> src/stores/auth.js -> src/router/index.js`
- 3-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/radioInsights.js -> src/services/syncService.js`
- 3-file cycle: `src/services/syncService.js -> src/stores/radio.js -> src/stores/radioInsights.js -> src/services/syncService.js`
- 3-file cycle: `src/router/index.js -> src/views/logoutView.vue -> src/stores/auth.js -> src/router/index.js`
- 3-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/health.js -> src/services/syncService.js`
- 3-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/player.js -> src/services/syncService.js`
- 3-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/vault.js -> src/services/syncService.js`
- 3-file cycle: `src/router/index.js -> src/views/InviteLanding.vue -> src/stores/auth.js -> src/router/index.js`
- 3-file cycle: `src/router/index.js -> src/views/homeView.vue -> src/stores/auth.js -> src/router/index.js`
- 3-file cycle: `src/router/index.js -> src/views/resetPasswordView.vue -> src/stores/auth.js -> src/router/index.js`
- 3-file cycle: `src/plugins/api.js -> src/stores/projects.js -> src/stores/utils.js -> src/plugins/api.js`
- 4-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/radio.js -> src/stores/radioInsights.js -> src/services/syncService.js`
- 4-file cycle: `src/components/headerSystem.vue -> src/stores/auth.js -> src/router/index.js -> src/views/homeView.vue -> src/components/headerSystem.vue`
- 5-file cycle: `src/router/index.js -> src/views/authView.vue -> src/stores/vault.js -> src/services/syncService.js -> src/stores/auth.js -> src/router/index.js`
- 5-file cycle: `src/services/syncService.js -> src/stores/auth.js -> src/stores/player.js -> src/stores/radio.js -> src/stores/radioInsights.js -> src/services/syncService.js`
- 5-file cycle: `src/components/headerSystem.vue -> src/components/startMenu/StartMenu.vue -> src/stores/auth.js -> src/router/index.js -> src/views/homeView.vue -> src/components/headerSystem.vue`
- 5-file cycle: `src/router/index.js -> src/views/homeView.vue -> src/stores/vault.js -> src/services/syncService.js -> src/stores/auth.js -> src/router/index.js`
- 5-file cycle: `src/components/SubscriptionModal.vue -> src/stores/auth.js -> src/router/index.js -> src/views/homeView.vue -> src/components/headerSystem.vue -> src/components/SubscriptionModal.vue`
- 5-file cycle: `src/components/headerSystem.vue -> src/stores/aiCredits.js -> src/stores/auth.js -> src/router/index.js -> src/views/homeView.vue -> src/components/headerSystem.vue`
- 5-file cycle: `src/components/radio/GenosRemoteHost.vue -> src/services/genosBridge/runtime.js -> src/stores/auth.js -> src/router/index.js -> src/views/homeView.vue -> src/components/radio/GenosRemoteHost.vue`

## Communities (197 total, 15 thin omitted)

### Community 0 - "HealthTrackingTab.vue"
Cohesion: 0.12
Nodes (4): selectedSummary(), latestValueDisplay(), recentCount(), trackerSummary()

### Community 1 - "KademTabs.vue"
Cohesion: 0.14
Nodes (6): checkScrollability(), currentTabId(), handler(), initResizeObserver(), mounted(), scrollToActiveTab()

### Community 2 - "KademNexo.vue"
Cohesion: 0.05
Nodes (26): appendBudgetAiMessage(), budgetAiStorageKey(), budgetGroupHeaderStyle(), budgetGroupStyle(), calendarDateParts(), confirmCsvImport(), countCsvDelimiters(), csvImportSummary() (+18 more)

### Community 4 - "RadioFlow.vue"
Cohesion: 0.05
Nodes (10): beforeUnmount(), fetch_search_results(), format_bytes(), handle_load_more(), is_player_lifted(), observe_lifted_player(), perform_mobile_search(), perform_search() (+2 more)

### Community 5 - "CategoryCombo.vue"
Cohesion: 0.19
Nodes (12): close(), filteredCategories(), handleOutsideClick(), handleViewportChange(), normalize(), open(), requestCreate(), sameId() (+4 more)

### Community 6 - "HealthWindow.vue"
Cohesion: 0.04
Nodes (19): activeTab(), cancelArchiveTracker(), cancelDeleteEvent(), cancelDeleteObject(), cancelDeleteTrackerGroup(), confirmArchiveTracker(), confirmDeleteEvent(), confirmDeleteObject() (+11 more)

### Community 7 - "NewProject.vue"
Cohesion: 0.10
Nodes (8): checkInviteErrors(), displayList(), handleCancelNewGroup(), handleCreateProject(), handleDeleteProject(), handleSave(), handleUpdateProject(), isMemberOwner()

### Community 9 - "decode_html_entities"
Cohesion: 0.23
Nodes (8): visible_tracks(), get_visible_playlist_tracks(), normalize_search(), sort_value(), title_collator, decode_html_entities(), decoded_cache, tracks

### Community 10 - "PlayerWrapper.vue"
Cohesion: 0.07
Nodes (16): bring_lyrics_to_front(), bring_video_to_front(), cycle_reaction(), format_seconds_to_time(), formatted_current_time(), formatted_duration(), handle_pip_play_toggle(), handle_player_dblclick() (+8 more)

### Community 11 - "NexoInvestmentsTab.vue"
Cohesion: 0.05
Nodes (11): buildSvgCurvePath(), calcCurveInterest(), calcCurveInvested(), calcCurveTotal(), goalCurrentAmount(), goalProgress(), heroProgressPercent(), heroProgressText() (+3 more)

### Community 12 - "homeView.vue"
Cohesion: 0.12
Nodes (4): checkIfReady(), handler(), init_connection_monitor(), preloadImage()

### Community 13 - "syncService.js"
Cohesion: 0.13
Nodes (24): attachmentUploads, finishAttachmentUpload(), reportAttachmentUpload(), isRadioInsightsTask(), LISTENING_COUNTERS, radioInsightsRepository, buildChangesArray(), delay() (+16 more)

### Community 14 - "AccountCenter.vue"
Cohesion: 0.14
Nodes (8): "auth.user.email"(), handleBiometricUnlock(), handleCloseModal(), handleSaveNewAccount(), mounted(), refreshVaultBiometricStatus(), toggleVaultBiometrics(), isBiometricCancellationError()

### Community 15 - "TrackList.vue"
Cohesion: 0.07
Nodes (13): create_fallback_thumb(), handle_add_queue(), handle_desktop_dbl_click(), handle_download_lyrics(), handle_row_click(), is_track_unavailable(), mounted(), on_drag_start() (+5 more)

### Community 16 - "PlaylistHeader.vue"
Cohesion: 0.07
Nodes (6): close_download_menu(), closeMenu(), format_total_duration_verbose(), toggle_download_menu(), toggle_options_menu(), total_duration_formatted()

### Community 17 - "BaseModal.vue"
Cohesion: 0.14
Nodes (17): beforeUnmount(), close(), destroyObservers(), handleKeydown(), handleMediaLoad(), handleMobileBack(), handler(), handleResize() (+9 more)

### Community 18 - "TaskDetailForm.vue"
Cohesion: 0.06
Nodes (6): cancel_edit_comment(), close_comment_menu(), delete_comment(), edit_comment(), handle_global_click(), save_edit_comment()

### Community 19 - "headerSystem.vue"
Cohesion: 0.11
Nodes (14): ai_credits_remaining(), ai_credits_total(), ai_credits_used(), closeAllPopups(), closeContextMenu(), handleMenuClick(), handler(), mobile_back() (+6 more)

### Community 20 - "reloadAll"
Cohesion: 0.11
Nodes (28): closeDeleteConfirm(), confirmDeleteAction(), deleteConnection(), deleteInvestmentEvent(), loadBudgets(), loadCategories(), loadConnections(), loadCreditCards() (+20 more)

### Community 21 - "main.js"
Cohesion: 0.15
Nodes (9): frames, vAnimateHeight, app, pinia, utils_store, router, routes, radioFlowApi (+1 more)

### Community 22 - "ConfirmationModal.vue"
Cohesion: 0.06
Nodes (9): sanitize(), sanitizedMessage(), setup(), check_cpf(), go_to_checkout(), handle_checkout(), request_cancel(), requestClose() (+1 more)

### Community 23 - "dependencies"
Cohesion: 0.06
Nodes (31): axios, dexie, @fortawesome/fontawesome-svg-core, @fortawesome/vue-fontawesome, lodash.isequal, markdown-it-task-lists, moment, dependencies (+23 more)

### Community 24 - "devDependencies"
Cohesion: 0.06
Nodes (31): eslint, @eslint/js, eslint-plugin-oxlint, eslint-plugin-vue, fake-indexeddb, globals, npm-run-all2, oxlint (+23 more)

### Community 25 - "HealthCheckinModal.vue"
Cohesion: 0.10
Nodes (10): clearAll(), clearField(), filledCount(), hasValue(), localDateTime(), parsedTags(), removeTag(), reset() (+2 more)

### Community 27 - "TaskRelations.vue"
Cohesion: 0.05
Nodes (12): completed_child_count(), has_markdown(), candidates(), completedChildrenCount(), isTaskDone(), toggleChildCompletion(), rendered_content(), hasMarkdown() (+4 more)

### Community 28 - "ProjectKanban.vue"
Cohesion: 0.08
Nodes (6): beforeUnmount(), close_confirmation(), handle_confirm_delete(), handler(), load_board(), on_column_drag_end()

### Community 29 - "authView.vue"
Cohesion: 0.09
Nodes (19): afterLogin(), auth(), checkBiometricSupport(), checkPasswordStrength(), confirmTrust(), continueAfterLogin(), continueAfterMfaCheck(), declineMfaSetup() (+11 more)

### Community 30 - "TrackOptionsMenu.vue"
Cohesion: 0.09
Nodes (8): beforeUnmount(), cancel_close(), close_on_hover(), open(), open_on_hover(), position_panel(), supports_hover(), toggle_on_touch()

### Community 31 - "genos_command.js"
Cohesion: 0.21
Nodes (19): consume(), content_tokens(), edit_distance(), first(), GENOS_QUERY_KEYS, has_genos_query(), is_liked_playlist_request(), is_requested_track_playing() (+11 more)

### Community 32 - "PlaylistSidebar.vue"
Cohesion: 0.13
Nodes (4): skeleton_style(), to_css_size(), loadingContinuity, APP_NAMES

### Community 33 - "app.js"
Cohesion: 0.25
Nodes (4): buildThemeStorageKey(), lightThemePaths, resolveThemeUserId(), systemTheme()

### Community 34 - "AgendaWindow.vue"
Cohesion: 0.07
Nodes (40): agenda(), autoRefresh(), closeModal(), completeHealth(), connectGoogle(), data(), disconnectGoogle(), FILTERS (+32 more)

### Community 35 - "normalize"
Cohesion: 0.16
Nodes (20): autoCategorize(), buildCsvObservation(), cleanCsvCell(), displayInsights(), findCategoryByName(), findColumnIndex(), handleCsvFileChange(), loadInsights() (+12 more)

### Community 36 - "VideoModal.vue"
Cohesion: 0.15
Nodes (15): beforeUnmount(), close_modal(), current_time(), exit_fullscreen_if_active(), handle_video_metadata(), is_playing(), load_video(), modelValue() (+7 more)

### Community 37 - "useAppStore"
Cohesion: 0.12
Nodes (14): handle_save_task(), open_related_task(), setTheme(), closeProjectView(), goToLogoutScreen(), handleLogoutClick(), mobile_back(), mounted() (+6 more)

### Community 38 - "MainInformations.vue"
Cohesion: 0.12
Nodes (4): cancelAddOccupation(), handleAddNewOccupation(), handleSaveBio(), toggleBioEdit()

### Community 39 - "NexoGenosPairing.vue"
Cohesion: 0.12
Nodes (8): beforeUnmount(), copy(), generate(), handler(), loadAccess(), reset(), tick(), userId()

### Community 40 - "MfaChallenge.vue"
Cohesion: 0.12
Nodes (6): METHOD_DESCRIPTIONS, METHOD_ICONS, METHOD_ORDER, sendEmail(), startCooldown(), submit()

### Community 41 - "NexoReceiptsTab.vue"
Cohesion: 0.07
Nodes (6): closeDetail(), dateLabel(), deleteConfirmDescription(), money(), viewLinkedTransaction(), receiptService

### Community 43 - "MacroCategoryCombo.vue"
Cohesion: 0.18
Nodes (11): close(), createValue(), filteredMacros(), handleOutsideClick(), handleViewportChange(), normalize(), open(), select() (+3 more)

### Community 45 - "refreshTransactionDrivenViews"
Cohesion: 0.18
Nodes (21): applyPendingCategorySelection(), applyTransactionPatch(), closeTransactionForm(), deleteTransaction(), enrichTransactionForList(), moveTransactions(), openConfirmation(), refreshPhysicalViews() (+13 more)

### Community 47 - "auth.js"
Cohesion: 0.13
Nodes (17): handleGenerateRecovery(), handleMigration(), handleRescue(), data(), accountsRepository, projectRepository, useProjectStore, base64ToBuffer() (+9 more)

### Community 48 - "SearchableDropdown.vue"
Cohesion: 0.13
Nodes (7): calculate_position(), close(), handle_click_outside(), mobile_back(), open(), select_option(), toggle()

### Community 49 - "OtpInput.vue"
Cohesion: 0.16
Nodes (9): codeComplete(), onInput(), codeComplete(), onInput(), digitsOnly(), formatRecoveryCode(), normalizeRecoveryCode(), OTP_LENGTH (+1 more)

### Community 50 - "ReauthModal.vue"
Cohesion: 0.11
Nodes (11): cancel(), clear(), handler(), METHOD_ORDER, onModelUpdate(), prepare(), sendEmail(), startCooldown() (+3 more)

### Community 52 - "mobileNavigation.js"
Cohesion: 0.10
Nodes (8): close(), mobile_back(), mobileNavigationMixin, windowNavigationKey, overlayScopeKey, overlayScopeMixin, browserHistory(), settled()

### Community 53 - "AudioSettingsPanel.vue"
Cohesion: 0.05
Nodes (19): reset_band(), update_band(), AUDIO_BANDS, audio_headroom_db(), AUDIO_PRESETS, bounded(), default_audio_settings(), sanitize_audio_settings() (+11 more)

### Community 54 - "findCategory"
Cohesion: 0.09
Nodes (27): addBudgetGroup(), addBudgetItem(), availableCategoriesForMacro(), budgetSummary(), buildTransactionSearchText(), categoriesForMacro(), categoryKey(), categoryTypeLabel() (+19 more)

### Community 55 - "BaseWindow.vue"
Cohesion: 0.13
Nodes (13): provide(), data(), focus(), minimize(), mobile_back(), provide(), reload_content(), startDrag() (+5 more)

### Community 56 - "QueueSidebar.vue"
Cohesion: 0.12
Nodes (20): animate_queue_changes(), AUTOSCROLL_END_EVENTS, AUTOSCROLL_POINTER_EVENTS, beforeUnmount(), capture_queue_positions(), get(), handle_drag_end(), handle_drag_start() (+12 more)

### Community 57 - "KanbanPresetPicker.vue"
Cohesion: 0.21
Nodes (10): PRESET_META, selectedPreset(), selectedRules(), DEFAULT_KANBAN_PRESET, getKanbanPreset(), getKanbanPresetColumns(), getKanbanPresetRules(), getPresetColumnType() (+2 more)

### Community 58 - "healthGroups.test.js"
Cohesion: 0.18
Nodes (3): mockLocalStorage, mockLocation, storage

### Community 59 - "RadioInsightsPanel.vue"
Cohesion: 0.07
Nodes (30): canPlay(), changeYear(), connected, currentYear, dateInputValue, dislikedCount, emptyStateIcon, emptyStateSubtitle (+22 more)

### Community 60 - "kanbanBoard.test.js"
Cohesion: 0.16
Nodes (6): createViteServer(), installMemoryStorage(), loadBoard(), stubRouter, withHierarchyBoard(), withProjectCreation()

### Community 61 - "moneyInput"
Cohesion: 0.22
Nodes (11): data(), localToday(), money(), moneyInput(), openTransactionForm(), parseMoneyInput(), signedMoney(), updateBudgetAmount() (+3 more)

### Community 62 - "financeRepository.js"
Cohesion: 0.19
Nodes (7): INVESTMENT_FLOW, isServerId(), normalizeFinanceText(), now(), replaceServerItemsPreservingPending(), sameCategorySignature(), withUpdatedAt()

### Community 63 - "NexoCsvPreviewModal.vue"
Cohesion: 0.22
Nodes (3): canPickGoal(), hasGoalColumn(), isInvestmentRow()

### Community 64 - "scripts"
Cohesion: 0.10
Nodes (20): scripts, build, dev, format, lint, lint:eslint, lint:oxlint, preview (+12 more)

### Community 65 - "genos_bridge.js"
Cohesion: 0.14
Nodes (19): deny(), createGenosBridge(), createNexoOps(), with_timeout(), bridge_error_result(), BRIDGE_ERRORS, bridge_fail(), bridge_ok() (+11 more)

### Community 66 - "run"
Cohesion: 0.18
Nodes (17): addDocuments(), archive(), createPurchase(), fetchReviews(), linkTransactions(), loadCandidates(), loadMore(), open() (+9 more)

### Community 67 - "switchComponent.vue"
Cohesion: 0.28
Nodes (3): handler(), mounted(), setIndicatorStyle()

### Community 68 - "CustomDropdown.vue"
Cohesion: 0.17
Nodes (8): beforeUnmount(), close(), handle_outside_pointer_down(), mobile_back(), open(), select_option(), toggle(), update_position()

### Community 69 - "radioNormalizationIntegration.test.js"
Cohesion: 0.05
Nodes (8): selectivePersistence(), Context, Media, Node, Parameter, Worklet, local_id(), makeStore()

### Community 70 - "App.vue"
Cohesion: 0.14
Nodes (18): created(), repairStorage(), canUseBrowserStorage(), clearLocalDbIssue(), consumeLocalDbIssue(), createIssuePayload(), createLocalDbUnavailableError(), emitLocalDbIssue() (+10 more)

### Community 71 - "HealthTrackerGroupModal.vue"
Cohesion: 0.32
Nodes (5): AVAILABLE_COLORS, AVAILABLE_ICONS, group(), reset(), visible()

### Community 72 - "clear_pasted_attachment"
Cohesion: 0.29
Nodes (7): active_tab(), attachment_icon(), beforeUnmount(), clear_pasted_attachment(), close_attachment_preview(), get_attachment_kind(), open_attachment()

### Community 73 - "DevicesSection.vue"
Cohesion: 0.15
Nodes (5): disconnectOthers(), guard(), RTF, runAction(), untrust()

### Community 74 - "reload"
Cohesion: 0.17
Nodes (13): changeView(), clearReceiptFilters(), connectionChanged(), fetchReceiptPage(), mounted(), "products.length"(), reload(), reprocess() (+5 more)

### Community 75 - "package.json"
Cohesion: 0.29
Nodes (6): engines, node, name, private, type, version

### Community 76 - "PipManager.vue"
Cohesion: 0.15
Nodes (17): current_music(), current_time(), draw_canvas_content(), draw_image_cover(), draw_pause_icon(), draw_play_icon(), draw_round_rect(), fill_text_with_ellipsis() (+9 more)

### Community 77 - "player.js"
Cohesion: 0.09
Nodes (30): setup(), setup(), api, check_system_health(), CSRF_EXEMPT_PATHS, ensureCsrfToken(), getCookie(), isCsrfExempt() (+22 more)

### Community 79 - "exclude"
Cohesion: 0.33
Nodes (5): compilerOptions, paths, exclude, dist, node_modules

### Community 80 - "resetPasswordView.vue"
Cohesion: 0.20
Nodes (9): backToPassword(), continueToSessions(), endsCurrentSession(), mounted(), passwordError(), resetResponse(), setResponse(), submitReset() (+1 more)

### Community 81 - ".prettierrc.json"
Cohesion: 0.40
Nodes (4): printWidth, $schema, semi, singleQuote

### Community 82 - "biometricAuth.js"
Cohesion: 0.19
Nodes (16): add(), deviceName(), mounted(), authenticateVaultWithBiometrics(), authenticateVaultWithLocalBiometrics(), bufferToBase64Url(), credentialForVerification(), getBiometricStatus() (+8 more)

### Community 83 - "healthObjectTypes.js"
Cohesion: 0.18
Nodes (5): HEALTH_ENTITY_TYPE_OPTIONS, HEALTH_OBJECT_TYPE_OPTIONS, HEALTH_SCHEDULE_TYPE_OPTION, HEALTH_SCHEDULE_TYPE_OPTIONS, storage

### Community 84 - "README.md"
Cohesion: 0.50
Nodes (3): ✨ Funcionalidades Principais, 📌 Sobre o Projeto, 🛠️ Tecnologias Utilizadas

### Community 85 - "snapshot_task"
Cohesion: 0.40
Nodes (6): apply_responsible_change(), get_clean_task_data(), handler(), is_dirty(), snapshot_task(), sync_responsible_wrapper()

### Community 86 - "HealthObjectModal.vue"
Cohesion: 0.13
Nodes (15): "form.object_type"(), localDateTime(), resetForm(), visible(), frequencyLabel(), openNewObjectModal(), addInterval(), localKey() (+7 more)

### Community 87 - "logoutView.vue"
Cohesion: 0.38
Nodes (4): beforeUnmount(), cleanupTimers(), mounted(), startLogoutSequence()

### Community 89 - "NexoPhysicalWealthTab.vue"
Cohesion: 0.05
Nodes (34): afterWrite(), applyReportFilter(), bankQueryKey(), changeSection(), findBank(), handler(), kinds, loadDashboardHistory() (+26 more)

### Community 90 - "SideModal.vue"
Cohesion: 0.22
Nodes (12): beforeUnmount(), checkMobile(), close(), destroyObservers(), handleKeydown(), handleWindowResize(), initObservers(), is_modal_active() (+4 more)

### Community 91 - "NexoMonthPicker.vue"
Cohesion: 0.08
Nodes (25): canShiftView(), data(), pickMonth(), selectedYear(), shiftView(), canStep(), close(), closeAndFocus() (+17 more)

### Community 97 - "HealthCategoryModal.vue"
Cohesion: 0.28
Nodes (3): localDate(), resetForm(), visible()

### Community 98 - "clampToMacroTone"
Cohesion: 0.24
Nodes (16): categoryTones(), currentCategoryToneColor(), currentToneLightness(), isCurrentCategoryTone(), onCategoryMacroColorInput(), onToneSliderChange(), setCategoryColor(), toneSliderTrackStyle() (+8 more)

### Community 99 - "HealthPublicCardTab.vue"
Cohesion: 0.09
Nodes (13): data(), emptyCard(), loadSettings(), mounted(), refreshQr(), save(), healthPublicCardService, copyFullSummary() (+5 more)

### Community 100 - "GenosRemoteHost.vue"
Cohesion: 0.16
Nodes (18): beforeUnmount(), BRIDGE_PROGRESS, consent(), consume_bridge(), created(), handler(), on_channel_message(), run() (+10 more)

### Community 101 - "UploadTrackModal.vue"
Cohesion: 0.25
Nodes (7): format_bytes(), handle_close(), handle_file_change(), modelValue(), probe_duration(), quota_error_message(), reset_selection()

### Community 102 - "getPlanLimits"
Cohesion: 0.18
Nodes (11): limits(), plan_limits(), video_quality_options(), can_download_individually(), plan_limits(), video_quality_options(), limits(), getOfflineVideoQualities() (+3 more)

### Community 103 - "LyricsModal.vue"
Cohesion: 0.29
Nodes (12): active_index(), check_scroll_position(), close_modal(), current_time(), get_track_key(), handle_scroll(), handler(), modelValue() (+4 more)

### Community 104 - "alexaAuthView.vue"
Cohesion: 0.18
Nodes (3): completeLink(), handleAlexaLogin(), onMfaVerified()

### Community 109 - "apiErrorMessage"
Cohesion: 0.19
Nodes (9): sendLink(), active(), loadDevices(), onDevicesChanged(), online(), reload(), apiErrorMessage(), mfaMethodLabels (+1 more)

### Community 110 - "global.js"
Cohesion: 0.27
Nodes (4): beginGlobalDrag(), endGlobalDrag(), resetGlobalDrag(), setGlobalDragging()

### Community 111 - "captureSyncSession"
Cohesion: 0.14
Nodes (19): deleteReceipt(), agendaEventData(), agendaRepository, buildAgendaDeleteTask(), buildAgendaUpsertTask(), EVENT_FIELDS, financeRepository, healthRepository (+11 more)

### Community 112 - "NexoTransactionsTable.vue"
Cohesion: 0.13
Nodes (8): allSelected(), isSelected(), moveSelected(), selectAll(), selectionKey(), toggleSelectAll(), toggleSelection(), transactions()

### Community 113 - "modalHistory.js"
Cohesion: 0.32
Nodes (11): currentUrl(), handlePopState(), modalStack, navigateBack(), navigationStack, needsHistory(), register(), registerNavigation() (+3 more)

### Community 114 - "NotificationTray.vue"
Cohesion: 0.10
Nodes (5): handleContextMenuAction(), isTrayOpen(), mounted(), openPrivacySettings(), updatePosition()

### Community 116 - "receipts.test.js"
Cohesion: 0.19
Nodes (8): dropColumn(), orderedColumns(), shiftColumn(), sortedRows(), moveReceiptColumn(), orderedReceiptColumns(), sortReceiptRows(), router

### Community 117 - "select_playlist"
Cohesion: 0.18
Nodes (13): close_search(), get_liked_tracks(), handle_create_playlist(), handle_delete_playlist(), handle_mobile_select_playlist(), handle_select_liked_playlist(), handler(), load_data() (+5 more)

### Community 118 - "Configuration.vue"
Cohesion: 0.40
Nodes (7): handlePwaInstall(), mounted(), getPwaInstallUnavailableMessage(), isIOSDevice(), isPwaInstalled(), isStandalone(), requestPwaInstall()

### Community 119 - "useAuthStore"
Cohesion: 0.14
Nodes (10): setup(), receiptRepository, deleting, owner(), syncing, personalSync, syncAgendaDelta(), syncHealthDelta() (+2 more)

### Community 120 - "TrackReaction.vue"
Cohesion: 0.40
Nodes (4): currentVote, props, store, votes

### Community 121 - "HealthObjectsTab.vue"
Cohesion: 0.16
Nodes (6): objectBadgeClass(), objectCardClass(), openEditObjectModal(), submitObject(), isHealthRoutine(), isHealthStockObject()

### Community 122 - "db.js"
Cohesion: 0.09
Nodes (25): LOCAL_DB_ERROR_NAMES, LOCAL_DB_ISSUE_EVENT, LOCAL_DB_ISSUE_KEY, runDbOperation(), SCHEMA_V10, SCHEMA_V14, SCHEMA_V19, SCHEMA_V20 (+17 more)

### Community 123 - "ProductivityWindow.vue"
Cohesion: 0.13
Nodes (6): handleWindowClick(), beforeUnmount(), close_app(), mobile_back(), window_store(), useWindowStore

### Community 125 - "agendaCalendar.js"
Cohesion: 0.12
Nodes (30): dayLabel(), groups(), overdue(), cells(), WEEKDAY_LABELS, columns(), goToday(), openItem() (+22 more)

### Community 126 - "ProjectsWindow.vue"
Cohesion: 0.12
Nodes (20): check_teleport_target(), close_tab(), close_tab_context_menu(), focus_active_tab(), focus_workspace_window(), handle_duplicate_tab(), handle_open_tab(), handle_tab_click() (+12 more)

### Community 128 - "finish_task_drag_preview"
Cohesion: 0.53
Nodes (6): cancel_task_drag_preview_cleanup(), finish_task_drag_preview(), measure_natural_column_height(), restore_task_drag_preview(), schedule_task_drag_preview_cleanup(), update_task_drag_preview()

### Community 129 - "RadioListeningTracker"
Cohesion: 0.22
Nodes (4): RadioListeningTracker, compactSong(), fixture(), song

### Community 130 - "financeService.js"
Cohesion: 0.20
Nodes (13): entityMatchesAnyServerId(), entityReferenceIds(), entityServerId(), financeService, findLocalMacro(), isServerId(), pendingDeleteServerIds(), preparePendingMacroUpdate() (+5 more)

### Community 131 - "financeNotificationDisplay.js"
Cohesion: 0.13
Nodes (19): transactionBelongsToSelectedMonth(), cardName(), visible(), findReviewCandidates(), purchasesForPayment(), purchasesTotal(), shouldShowPaymentOrigin(), sourceLabel() (+11 more)

### Community 132 - "download_attachment"
Cohesion: 0.29
Nodes (7): attachment_status_label(), download_attachment(), get_attachment_download_name(), is_attachment_deleting(), is_attachment_downloading(), remove_attachment(), trigger_browser_download()

### Community 133 - "genosBridge.test.js"
Cohesion: 0.11
Nodes (6): BRIDGE_OPS, encode_bridge_request(), to_base64url(), NOW, request_query(), storage

### Community 134 - "NexoCreditTab.vue"
Cohesion: 0.20
Nodes (3): cardFilterOptions(), labelFor(), cardLabel()

### Community 135 - "upload_attachment_file"
Cohesion: 0.33
Nodes (6): confirm_pasted_attachment(), handle_attachment_selected(), refresh_attachment_row(), upload_attachment_file(), uploading_attachment_ids(), upsert_attachment_row()

### Community 137 - "RecoveryEmailModal.vue"
Cohesion: 0.22
Nodes (8): submit(), cancel(), confirm(), modelValue(), reset(), sendCode(), startCooldown(), apiErrorCode()

### Community 138 - "healthInsights.js"
Cohesion: 0.35
Nodes (9): patterns(), checkinsInPeriod(), comparePattern(), findPatterns(), hasValue(), observedOptions(), trackerSeries(), checkins (+1 more)

### Community 139 - "animate_filter_change"
Cohesion: 0.25
Nodes (8): animate_filter_change(), animate_filter_task(), beforeUnmount(), cancel_filter_task_animations(), filter_values(), on_task_drag_end(), on_task_drag_start(), stop_tracking_task_drag()

### Community 140 - "findMacroByName"
Cohesion: 0.22
Nodes (10): categoryTargetMacro(), findMacroByName(), handleNewCategoryRequest(), macroKey(), onCategoryMacroChange(), openCategoryForm(), openCategoryFormForTransaction(), openMacroForm() (+2 more)

### Community 141 - "biometricDeclinedKey"
Cohesion: 0.38
Nodes (7): remove(), biometricDeclinedKey(), confirmBiometrics(), declineBiometrics(), finishLogin(), getErrorMessage(), loginWithBiometrics()

### Community 142 - "HealthTrackingOverview.vue"
Cohesion: 0.24
Nodes (3): hasRecordedValue(), latestValue(), trackerSummaryData()

### Community 143 - "selectFiles"
Cohesion: 0.19
Nodes (13): active(), beforeUnmount(), captureReference(), closeCaptureModal(), closePreview(), currentUserId(), documentAction(), photograph() (+5 more)

### Community 144 - "ProjectStatusDropdown.vue"
Cohesion: 0.29
Nodes (3): close_dropdown(), mounted(), select_status()

### Community 145 - "TotpSetupModal.vue"
Cohesion: 0.39
Nodes (5): cancel(), confirm(), modelValue(), reset(), start()

### Community 146 - "AgendaEventModal.vue"
Cohesion: 0.09
Nodes (26): askDelete(), beforeUnmount(), blankForm(), buildForm(), cleanupHistory(), data(), formFromEvent(), formFromInitial() (+18 more)

### Community 147 - "db"
Cohesion: 0.26
Nodes (10): db, BACKGROUND_TAG, backgroundPull(), api, authStore(), initializeNotifications(), notificationLabels, notificationModuleApps (+2 more)

### Community 148 - "openConfirmation"
Cohesion: 0.33
Nodes (7): delete_track(), execute_add_track(), handle_add_to_another_playlist(), handle_delete_track(), handle_upload_submit(), openConfirmation(), verify_and_add_track()

### Community 149 - "close_options"
Cohesion: 0.25
Nodes (8): close_options(), close_search(), emit_delete_request(), handle_click_outside_search(), open_type_config(), show_new_task_form(), start_rename(), toggle_search()

### Community 150 - "close_playlist_filter"
Cohesion: 0.40
Nodes (5): close_playlist_filter(), close_playlist_filter_on_escape(), close_playlist_filter_on_outside_click(), mobile_back(), toggle_playlist_filter()

### Community 151 - "ImageCropperModal.vue"
Cohesion: 0.15
Nodes (4): modelValue(), reset_state(), save_crop(), trigger_input()

### Community 152 - "windows.js"
Cohesion: 0.24
Nodes (5): finite(), isStateMap(), normalizeWindowStates(), position(), size()

### Community 153 - "deleteInvestmentGoal"
Cohesion: 0.38
Nodes (7): deleteInvestmentGoal(), investmentGoalKey(), investmentGoalMatches(), removeInvestmentGoalFromList(), requestDeleteInvestmentGoal(), saveInvestmentGoal(), upsertInvestmentGoalInList()

### Community 154 - "receiptItemGrouping.js"
Cohesion: 0.38
Nodes (6): assignProduct(), displayedReceiptItems(), formatScaled(), groupReceiptItems(), matchingReceiptItemIds(), scaled()

### Community 155 - "HealthActionModal.vue"
Cohesion: 0.20
Nodes (3): localDateTime(), resetForm(), visible()

### Community 158 - "NexoTransactionModal.vue"
Cohesion: 0.20
Nodes (3): options(), paymentMethods(), paymentMethodChoices()

### Community 159 - "genosAccess.js"
Cohesion: 0.23
Nodes (10): allow(), authorize_scopes(), GENOS_ALL_SCOPES, GENOS_KEY_STORAGE, GENOS_SCOPES_STORAGE, has_scopes(), LEGACY_SCOPES, read() (+2 more)

### Community 160 - "cancel_create_task"
Cohesion: 1.00
Nodes (3): cancel_create_task(), handle_click_outside_creation(), handle_create_task()

### Community 162 - "usePlayerStore"
Cohesion: 0.18
Nodes (11): activeTab(), activeInvestmentTab(), createGoalForm(), data(), mounted(), resetGoalForm(), submitGoal(), updateChartDimensions() (+3 more)

### Community 170 - "agendaLinks.js"
Cohesion: 0.23
Nodes (14): descriptionChips(), locationBadge(), noteSegments(), describeLink(), findLinks(), isAddressLike(), LINK_PATTERN, linkChip() (+6 more)

### Community 174 - "GlobalPlayerHost.vue"
Cohesion: 0.47
Nodes (3): create_yt_player(), init_youtube_api(), mounted()

### Community 175 - "genosBridge/health.js"
Cohesion: 0.33
Nodes (11): bad_request(), createHealthOps(), FREQUENCY_UNITS, KINDS, parse_anchor(), schedule_fields(), text(), type_label() (+3 more)

### Community 176 - "MfaSection.vue"
Cohesion: 0.24
Nodes (4): disable(), regenerate(), removeRecoveryEmail(), run()

### Community 177 - "financeCredit.js"
Cohesion: 0.16
Nodes (9): localDashboard(), CASH_PAYMENT_METHODS, creditSummary(), normalizePaymentOrigin(), PAYMENT_METHODS, paymentMethodLabel(), installMemoryStorage(), loadOfflineFinance() (+1 more)

### Community 178 - "genosBridge/agenda.js"
Cohesion: 0.23
Nodes (11): allItems(), bad_request(), createAgendaOps(), parse_day(), serialize_agenda_item(), text(), addInterval(), healthItem() (+3 more)

### Community 180 - "event"
Cohesion: 0.40
Nodes (5): event(), mounted(), mounted(), mounted(), mounted()

### Community 183 - "buildCsvExactKey"
Cohesion: 0.31
Nodes (10): buildCsvExactKey(), buildCsvLegacyKey(), buildTransactionCandidateMaps(), consumeCandidate(), csvAmountKey(), csvDateOnly(), csvHasMeaningfulTime(), filterCsvDuplicates() (+2 more)

### Community 184 - "PrivacySettings.vue"
Cohesion: 0.19
Nodes (9): activate(), deactivate(), handler(), load(), online(), save(), showMessage(), agendaLeadOptions (+1 more)

### Community 185 - "authSession.js"
Cohesion: 0.36
Nodes (9): canUseLocalStorage(), clearSessionRefresh(), getLastSessionRefresh(), getSessionRefreshRemainingMs(), hasValidSessionRefresh(), markSessionRefreshed(), restoreSessionRefreshFromTimestamp(), SESSION_MAX_AGE_MS (+1 more)

### Community 187 - "NexoFilterPanel.vue"
Cohesion: 0.60
Nodes (3): close(), mounted(), updateSize()

### Community 188 - "fetchProducts"
Cohesion: 0.67
Nodes (3): chooseProduct(), fetchProducts(), loadProducts()

### Community 189 - "HealthTrackerModal.vue"
Cohesion: 0.32
Nodes (4): reset(), tracker(), VALUE_TYPES, visible()

### Community 190 - "parse_bridge_command"
Cohesion: 0.36
Nodes (7): ATTEMPTS, record_bridge_event(), reply_to_genos(), first(), is_bridge_query(), is_valid_port(), parse_bridge_command()

### Community 191 - "start_ticker"
Cohesion: 0.29
Nodes (7): get_current_time(), get_duration(), handler(), load_lyrics_from_cache(), mounted(), start_ticker(), update_playback_position()

### Community 192 - "stores/health.js"
Cohesion: 0.33
Nodes (5): DIGESTIVE_WELLBEING_TEMPLATE, controlFields, DEFAULT_HEALTH_UNITS, DEFAULT_TRACKER_GROUPS, HEALTH_RECORD_TYPES

### Community 193 - "set_volume"
Cohesion: 0.50
Nodes (4): set_volume(), toggle_mute(), update_volume(), update_volume_from_external()

## Knowledge Gaps
- **202 isolated node(s):** `$schema`, `semi`, `singleQuote`, `printWidth`, `paths` (+197 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `useAuthStore` connect `useAuthStore` to `KademNexo.vue`, `KanbanColumn.vue`, `financeService.js`, `HealthWindow.vue`, `NewProject.vue`, `homeView.vue`, `syncService.js`, `AccountCenter.vue`, `selectFiles`, `PlaylistHeader.vue`, `TrackList.vue`, `TaskDetailForm.vue`, `headerSystem.vue`, `biometricDeclinedKey`, `ConfirmationModal.vue`, `ImageCropperModal.vue`, `windows.js`, `TaskRelations.vue`, `ProjectKanban.vue`, `authView.vue`, `usePlayerStore`, `useAppStore`, `MainInformations.vue`, `NexoGenosPairing.vue`, `NexoReceiptsTab.vue`, `auth.js`, `ReauthModal.vue`, `authSession.js`, `stores/health.js`, `run`, `player.js`, `resetPasswordView.vue`, `biometricAuth.js`, `HealthObjectModal.vue`, `logoutView.vue`, `apiErrorMessage`, `captureSyncSession`, `db.js`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Why does `usePlayerStore` connect `usePlayerStore` to `RadioListeningTracker`, `KademNexo.vue`, `RadioFlow.vue`, `HealthWindow.vue`, `PlayerWrapper.vue`, `NexoInvestmentsTab.vue`, `TrackList.vue`, `windows.js`, `PlaylistSidebar.vue`, `AgendaWindow.vue`, `VideoModal.vue`, `radioFlowWidget.vue`, `GlobalPlayerHost.vue`, `auth.js`, `AudioSettingsPanel.vue`, `QueueSidebar.vue`, `RadioInsightsPanel.vue`, `moneyInput`, `player.js`, `GenosRemoteHost.vue`, `LyricsModal.vue`, `useAuthStore`, `ProductivityWindow.vue`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Why does `useAppStore` connect `useAppStore` to `RadioFlow.vue`, `homeView.vue`, `AccountCenter.vue`, `TaskDetailForm.vue`, `headerSystem.vue`, `main.js`, `ProjectKanban.vue`, `PlaylistSidebar.vue`, `app.js`, `ProjectList.vue`, `auth.js`, `MfaSection.vue`, `mobileNavigation.js`, `DesktopWindowManager.vue`, `BaseWindow.vue`, `QueueSidebar.vue`, `App.vue`, `DevicesSection.vue`, `biometricAuth.js`, `GenosRemoteHost.vue`, `apiErrorMessage`, `NotificationTray.vue`, `Configuration.vue`, `useAuthStore`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `usePlayerStore` (e.g. with `track()` and `.flush()`) actually correct?**
  _`usePlayerStore` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `semi`, `singleQuote` to the rest of the system?**
  _202 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `HealthTrackingTab.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.12418300653594772 - nodes in this community are weakly interconnected._
- **Should `KademTabs.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.1368421052631579 - nodes in this community are weakly interconnected._