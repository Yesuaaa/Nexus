package com.nexus.app.core.components

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.*
import androidx.compose.runtime.*
import com.nexus.app.core.config.UserPreferences
import kotlinx.datetime.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun NexusDateTimeField(value: String, onChange: (String) -> Unit, enabled: Boolean = true) {
    var choosing by remember { mutableStateOf(false) }
    var selectedDate by remember { mutableStateOf<Long?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val zone = TimeZone.of(UserPreferences.current.timeZone)
    OutlinedButton(enabled = enabled, onClick = { choosing = true; selectedDate = null; error = null }) { Text(value.ifBlank { "Choose date and time (${zone.id})" }) }
    if(choosing && selectedDate == null) {
        val date = rememberDatePickerState(initialSelectedDateMillis = Clock.System.now().toEpochMilliseconds())
        DatePickerDialog(onDismissRequest = {choosing = false}, confirmButton = {TextButton(enabled = date.selectedDateMillis != null, onClick = {selectedDate = date.selectedDateMillis}) {Text("Choose time")}}, dismissButton = {TextButton(onClick = {choosing = false}) {Text("Cancel")}}) { DatePicker(state = date) }
    }
    if(choosing && selectedDate != null) {
        val time = rememberTimePickerState(is24Hour = UserPreferences.current.timeFormat == "24h")
        AlertDialog(onDismissRequest = {choosing = false}, title = {Text("Time (${zone.id})")}, text = {Column {TimePicker(state = time); error?.let {Text(it, color = MaterialTheme.colorScheme.error)}}}, confirmButton = {TextButton(onClick = {
            val date = Instant.fromEpochMilliseconds(selectedDate!!).toLocalDateTime(TimeZone.UTC).date
            val local = date.atTime(time.hour, time.minute)
            val instant = local.toInstant(zone)
            if(instant <= Clock.System.now() || instant.toLocalDateTime(zone) != local) error = "Choose a valid future time."
            else { onChange(local.toString().replace('T',' ')); choosing = false }
        }) {Text("Use this time")}}, dismissButton = {TextButton(onClick = {choosing = false}) {Text("Cancel")}})
    }
}
