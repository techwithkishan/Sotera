import { api } from './api';

export function subscribeToAgentStream(sessionId, onMessage, onError) {
  if (sessionId && sessionId.startsWith('mock-')) {
    // Simulate background agent logs stream for local development
    const logs = [
      { agent: 'PlannerAgent', status: 'IN_PROGRESS', message: 'Analyzing timeline and breaking down milestones...' },
      { agent: 'PlannerAgent', status: 'DONE', message: 'Successfully generated 3 actionable subtasks.' },
      { agent: 'PrioritizerAgent', status: 'IN_PROGRESS', message: 'Evaluating workload and calculating urgency ratios...' },
      { agent: 'PrioritizerAgent', status: 'DONE', message: 'Priority assignments complete.' }
    ];
    
    let index = 0;
    const interval = setInterval(() => {
      if (index < logs.length) {
        onMessage(logs[index]);
        index++;
      } else {
        clearInterval(interval);
      }
    }, 1500);
    
    return {
      close: () => clearInterval(interval)
    };
  }

  const url = api.getStreamUrl(sessionId);
  let eventSource = new EventSource(url, { withCredentials: true });

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch (e) {
      console.error('Failed to parse SSE data', e);
    }
  };

  eventSource.onerror = (err) => {
    console.error('SSE connection error:', err);
    if (onError) onError(err);
    eventSource.close();
  };

  return {
    close: () => {
      if (eventSource) {
        eventSource.close();
      }
    }
  };
}
