package be.recoveryheroes.app.car

import android.content.Intent
import android.net.Uri
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import be.recoveryheroes.app.Active
import be.recoveryheroes.app.CallModel
import be.recoveryheroes.app.R
import be.recoveryheroes.app.TrackingService

/** Active intervention: navigate to the exact location and share my position (explicit button, stops with the call). */
class ActiveScreen(ctx: CarContext, private val active: Active) : Screen(ctx) {
    override fun onGetTemplate(): Template {
        val pane = Pane.Builder()
            .addRow(Row.Builder().setTitle(carContext.getString(R.string.car_active_title)).addText(active.status).build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_navigate)).setOnClickListener { navigate() }.build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_share)).setOnClickListener { share() }.build())
            .build()
        return PaneTemplate.Builder(pane).setTitle(carContext.getString(R.string.car_active_title)).setHeaderAction(Action.BACK).build()
    }

    private fun navigate() {
        try {
            carContext.startCarApp(Intent(CarContext.ACTION_NAVIGATE, Uri.parse(CallModel.navigateUri(active.lat, active.lng))))
        } catch (e: Exception) {
            CarToast.makeText(carContext, R.string.car_failed, CarToast.LENGTH_LONG).show()
        }
    }

    private fun share() {
        try {
            TrackingService.start(carContext, active.id)
            CarToast.makeText(carContext, R.string.car_sharing, CarToast.LENGTH_LONG).show()
        } catch (e: Exception) {
            CarToast.makeText(carContext, R.string.car_failed, CarToast.LENGTH_LONG).show()
        }
    }
}
