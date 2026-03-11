<template>
    <section class="stack">
        <article class="card">
            <h2>Inspection Detail</h2>
            <p class="muted">
                Creates inspection records immediately when authenticated and online; otherwise stores local draft + queued sync item to benchmark offline durability.
            </p>

            <form class="stack" @submit.prevent="createInspection">
                <label>
                    Title
                    <input v-model="form.title" type="text" maxlength="120" required />
                </label>

                <label>
                    Notes
                    <textarea v-model="form.notes" rows="4" maxlength="5000"></textarea>
                </label>

                <button class="btn" :disabled="busy">
                    {{ busy ? 'Saving...' : 'Create Inspection' }}
                </button>
            </form>

            <p class="muted" v-if="lastResult">
                Created in <strong>{{ lastResult.mode }}</strong> mode with ID
                <code>{{ lastResult.data.id }}</code>
            </p>
            <p class="error" v-if="errorMessage">{{ errorMessage }}</p>
        </article>

        <article class="card" v-if="selectedInspection">
            <h3>Selected Inspection</h3>
            <p><strong>ID:</strong> <code>{{ selectedInspection.id }}</code></p>
            <p><strong>Title:</strong> {{ selectedInspection.title }}</p>
            <p><strong>Status:</strong> {{ selectedInspection.status }}</p>
            <p><strong>Updated:</strong> {{ selectedInspection.updated_at }}</p>
        </article>

        <article class="card" v-else>
            <h3>Pick Inspection</h3>
            <p class="muted">Select one from Dashboard to view details here.</p>
        </article>
    </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useInspectionsStore } from '@/stores/inspections';
import { useRuntimeStore } from '@/stores/runtime';

const inspectionsStore = useInspectionsStore();
const runtimeStore = useRuntimeStore();
const route = useRoute();
const router = useRouter();

const busy = ref(false);
const errorMessage = ref('');
const lastResult = ref(null);

const form = reactive({
    title: 'Boiler Room',
    notes: 'Pressure gauge observed near threshold.',
});

const selectedInspection = computed(() => {
    const inspectionId = route.params.id;
    if (!inspectionId) {
        return null;
    }

    return inspectionsStore.byId(String(inspectionId));
});

onMounted(async () => {
    inspectionsStore.initializeCache();

    if (inspectionsStore.items.length === 0) {
        await inspectionsStore.fetchInspections();
    }
});

async function createInspection() {
    busy.value = true;
    errorMessage.value = '';

    try {
        const result = await inspectionsStore.createInspection({
            title: form.title,
            notes: form.notes,
            captured_at: new Date().toISOString(),
            device_info: {
                platform: runtimeStore.platform,
                network: runtimeStore.networkStatus.type,
            },
        });

        lastResult.value = result;
        await router.replace(`/inspection/${result.data.id}`);
    } catch (error) {
        errorMessage.value = error?.message || 'Unable to create inspection.';
    } finally {
        busy.value = false;
    }
}
</script>
