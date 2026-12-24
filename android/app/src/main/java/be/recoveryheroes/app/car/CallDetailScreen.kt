package be.recoveryheroes.app.car

import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import be.recoveryheroes.app.Call
import be.recoveryheroes.app.CallModel
import be.recoveryheroes.app.Http
import be.recoveryheroes.app.R
import java.util.concurrent.Executors

/** One open call with Accept / Decline. Accepting sends a default ETA of 30 min (the driver cannot type). */
class CallDetailScreen(ctx: CarContext, private val call: Call) : Screen(ctx) {
    private val io = Executors.newSingleThreadExecutor()

    override fun onGetTemplate(): Template {
        val pane = Pane.Builder()
            .addRow(Row.Builder().setTitle(carContext.getString(R.string.car_distance, CallModel.distanceLabel(call.distanceKm))).addText(call.vehicle ?: "").build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_accept)).setOnClickListener { respond("accept") }.build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_decline)).setOnClickListener { respond("decline") }.build())
            .build()
        return PaneTemplate.Builder(pane).setTitle(carContext.getString(R.string.car_calls_title)).setHeaderAction(Action.BACK).build()
    }

    private fun respond(action: String) {
        io.execute {
            val msg = try {
                val body = """{"incidentId":"${call.id}","action":"$action","eta":30}"""
                val r = Http.request(carContext, "POST", "/api/hero/respond", body)
                when {
                    r.code != 200 -> R.string.car_failed
                    action == "decline" -> R.string.car_declined
                    r.body.contains("ACCEPTED") -> R.string.car_accepted
                    r.body.contains("TAKEN") -> R.string.car_taken
                    else -> R.string.car_failed
                }
            } catch (e: Exception) {
                R.string.car_failed
            }
            carContext.mainExecutor.execute {
                CarToast.makeText(carContext, msg, CarToast.LENGTH_LONG).show()
                screenManager.pop()
            }
        }
    }
}
