<template>
    <div class="custom-dropdown" ref="dropdownRoot">
        <div ref="trigger" class="dropdown-trigger" @click="toggle" :class="{ 'is-open': is_open }">
            <div class="trigger-content">
                <slot name="trigger" :selected="modelValue" :placeholder="placeholder">
                    <span v-if="!modelValue" class="placeholder">{{ placeholder }}</span>
                    <span v-else>{{ label_getter(modelValue) }}</span>
                </slot>
            </div>
            <font-awesome-icon icon="chevron-down" class="arrow-icon" :class="{ 'rotated': is_open }" />
        </div>

        <Teleport :to="overlay_target">
            <transition name="dropdown-fade">
                <div v-if="is_open" v-show="overlay_active" ref="dropdownMenu" class="dropdown-menu glass" :style="menu_style">
                    <ul class="dropdown-list">
                        <li v-for="(option, index) in options" :key="index" class="dropdown-item"
                            :class="{ 'is-selected': is_selected(option) }" @click.stop="select_option(option)">
                            <slot name="option" :option="option">
                                {{ label_getter(option) }}
                            </slot>
                        </li>
                    </ul>
                </div>
            </transition>
        </Teleport>
    </div>
</template>

<script>
import { overlayScopeMixin } from '@/utils/overlayScope';
import { mobileNavigationMixin } from '@/utils/mobileNavigation';
export default {
    name: 'CustomDropdown',
    mixins: [overlayScopeMixin, mobileNavigationMixin],
    mobileBackPriority: 200,
    props: {
        modelValue: {
            type: [Object, String, Number, null],
            default: null
        },
        options: {
            type: Array,
            required: true,
            default: () => []
        },
        placeholder: {
            type: String,
            default: 'Selecione...'
        },
        labelKey: {
            type: String,
            default: 'name'
        },
        // Largura mínima do menu (px) para gatilhos compactos; 0 = largura do gatilho.
        menuMinWidth: {
            type: Number,
            default: 0
        }
    },
    emits: ['update:modelValue', 'change'],
    data() {
        return {
            is_open: false,
            menu_style: {}
        };
    },
    computed: {
        mobile_back_active() {
            return this.is_open && this.overlay_active && (this.overlayScope?.interactive ?? true);
        }
    },
    methods: {
        mobile_back() { this.close(); },
        toggle() {
            if (this.is_open) {
                this.close();
                return;
            }

            this.open();
        },
        open() {
            this.is_open = true;
            this.update_position();
            this.$nextTick(this.update_position);
            window.addEventListener('resize', this.update_position, { passive: true });
            window.addEventListener('scroll', this.update_position, { passive: true, capture: true });
            document.addEventListener('pointerdown', this.handle_outside_pointer_down);
        },
        close() {
            if (!this.is_open) return;

            this.is_open = false;
            window.removeEventListener('resize', this.update_position);
            window.removeEventListener('scroll', this.update_position, true);
            document.removeEventListener('pointerdown', this.handle_outside_pointer_down);
        },
        update_position() {
            const trigger = this.$refs.trigger;
            if (!trigger || !this.overlay_active) return;

            const rect = this.overlay_rect(trigger);
            const { width: viewport_width, height: viewport_height } = this.overlay_viewport();
            const width = Math.min(Math.max(rect.width, this.menuMinWidth), Math.max(0, viewport_width - 16));
            const left = Math.max(8, Math.min(rect.left, viewport_width - width - 8));
            const space_below = viewport_height - rect.bottom - 8;
            const space_above = rect.top - 8;
            const menu_height = Math.min(this.$refs.dropdownMenu?.scrollHeight || 220, 220);
            const open_upwards = space_below < menu_height && space_above > space_below;
            const available_space = Math.max(80, (open_upwards ? space_above : space_below) - 8);

            this.menu_style = {
                position: 'fixed',
                left: `${left}px`,
                width: `${width}px`,
                maxHeight: `${Math.min(220, available_space)}px`,
                zIndex: 100001,
                top: open_upwards ? 'auto' : `${rect.bottom + 4}px`,
                bottom: open_upwards ? `${viewport_height - rect.top + 4}px` : 'auto'
            };
        },
        handle_outside_pointer_down(event) {
            if (!this.overlay_active) return;
            const clicked_trigger = this.$refs.dropdownRoot?.contains(event.target);
            const clicked_menu = this.$refs.dropdownMenu?.contains(event.target);
            if (!clicked_trigger && !clicked_menu) this.close();
        },
        select_option(option) {
            this.$emit('update:modelValue', option);
            this.$emit('change', option);
            this.close();
        },
        label_getter(option) {
            if (typeof option === 'object' && option !== null) {
                return option[this.labelKey] || JSON.stringify(option);
            }
            return option;
        },
        is_selected(option) {
            if (typeof option === 'object' && this.modelValue && typeof this.modelValue === 'object') {
                return JSON.stringify(option) === JSON.stringify(this.modelValue);
            }
            return option === this.modelValue;
        }
    },
    beforeUnmount() {
        this.close();
    },
    watch: {
        overlay_active(value) { if (value && this.is_open) this.$nextTick(this.update_position); },
        'overlayScope.width'() { if (this.is_open) this.$nextTick(this.update_position); },
        'overlayScope.height'() { if (this.is_open) this.$nextTick(this.update_position); }
    }
};
</script>

<style scoped>
.custom-dropdown {
    position: relative;
    width: 100%;
    user-select: none;
}

.dropdown-trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 42px;
    padding: 8px 12px;
    background-color: var(--white);
    border: 1px solid var(--gray-300);
    border-radius: var(--radius-sm);
    cursor: pointer;
    transition: border-color 0.2s, box-shadow 0.2s;
}

.dropdown-trigger:hover {
    border-color: var(--gray-100);
}

.dropdown-trigger.is-open {
    border-color: var(--deep-blue);
    box-shadow: 0 0 0 3px rgba(31, 39, 76, 0.1);
}

.trigger-content {
    flex-grow: 1;
    display: flex;
    align-items: center;
}

.arrow-icon {
    margin-left: 8px;
    font-size: 0.75rem;
    color: var(--gray-300);
    transition: transform 0.3s ease;
}

.arrow-icon.rotated {
    transform: rotate(180deg);
}

.placeholder {
    color: var(--gray-300);
}

.dropdown-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    width: 100%;
    max-height: 220px;
    overflow-y: auto;
    background-color: var(--white);
    border-radius: var(--radius-sm);
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
    z-index: 100;
    padding: 4px 0;
    border: 1px solid var(--gray-700);
    box-sizing: border-box;
}

.dropdown-list {
    list-style: none;
    padding: 0;
    margin: 0;
}

.dropdown-item {
    padding: 10px 12px;
    cursor: pointer;
    transition: background-color 0.15s;
    display: flex;
    align-items: center;
    font-size: var(--fontsize-sm);
    color: var(--deep-blue);
}

.dropdown-item:hover {
    background-color: var(--gray-700);
}

.dropdown-item.is-selected {
    background-color: rgba(31, 39, 76, 0.05);
    font-weight: 500;
}

.dropdown-fade-enter-active,
.dropdown-fade-leave-active {
    transition: opacity 0.2s ease, transform 0.2s ease;
}

.dropdown-fade-enter-from,
.dropdown-fade-leave-to {
    opacity: 0;
    transform: translateY(-5px);
}
</style>
